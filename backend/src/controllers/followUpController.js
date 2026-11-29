const { FollowUp } = require('../models/FollowUp');
const { Lead } = require('../models/Lead');
const { Customer } = require('../models/Customer');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const {
  getAuthorizedTeamIds,
  buildTeamRecordFilter,
  resolveAssignee,
  canAccessAssignedRecord,
  isUserInAuthorizedScope
} = require('../utils/assigneeHelper');
const { recordActivity } = require('../utils/activityLogger');

/**
 * Helper to check whether an authenticated user can access a specific FollowUp
 */
const canAccessFollowUp = async (user, followUp) => {
  if (user.role === 'admin') return true;

  const teamIds = user.role === 'manager' ? await getAuthorizedTeamIds(user) : [user._id];
  if (await canAccessAssignedRecord(user, followUp, teamIds)) return true;

  const idSet = new Set(teamIds.map((id) => id.toString()));
  if (followUp.createdBy && idSet.has((followUp.createdBy._id || followUp.createdBy).toString())) {
    return true;
  }

  if (followUp.leadId) {
    const leadId = followUp.leadId._id || followUp.leadId;
    const lead = await Lead.findById(leadId).select('assignedSalesExecutive createdBy');
    if (lead && (await canAccessAssignedRecord(user, lead, teamIds))) return true;
  }

  if (followUp.customerId) {
    const customerId = followUp.customerId._id || followUp.customerId;
    const customer = await Customer.findById(customerId).select('assignedSalesExecutive createdBy');
    if (customer && (await canAccessAssignedRecord(user, customer, teamIds))) return true;
  }

  return false;
};

/**
 * @desc    Create a new Follow-up for a lead or customer
 * @route   POST /api/followups
 * @access  Private
 */
const createFollowUp = async (req, res, next) => {
  try {
    const {
      leadId,
      customerId,
      assignedSalesExecutive,
      followUpDate,
      followUpTime,
      followUpType,
      discussionNotes,
      followUpStatus,
      outcome,
      nextFollowUpDate
    } = req.body;

    let lead = null;
    let customer = null;

    if (leadId) {
      lead = await Lead.findById(leadId);
      if (!lead) {
        return sendError(res, 404, `Lead with ID '${leadId}' not found`, [
          { field: 'leadId', message: 'Referenced lead does not exist' }
        ]);
      }
      if (!(await canAccessAssignedRecord(req.user, lead))) {
        return sendError(res, 403, 'Forbidden: You cannot schedule follow-ups for another team or executive\'s lead');
      }
    }

    if (customerId) {
      customer = await Customer.findById(customerId);
      if (!customer) {
        return sendError(res, 404, `Customer with ID '${customerId}' not found`, [
          { field: 'customerId', message: 'Referenced customer does not exist' }
        ]);
      }
      if (!(await canAccessAssignedRecord(req.user, customer))) {
        return sendError(res, 403, 'Forbidden: You cannot schedule follow-ups for another team or executive\'s customer');
      }
    }

    let assigneeId = null;
    let assigneeModel = 'User';

    if (assignedSalesExecutive) {
      if (req.user.role === 'sales_executive' && assignedSalesExecutive.toString() !== req.user._id.toString()) {
        return sendError(res, 403, 'Forbidden: Sales executives cannot assign follow-ups to other users');
      }
      const resolved = await resolveAssignee(assignedSalesExecutive, req.user);
      if (resolved.error) {
        return sendError(res, resolved.error.statusCode, resolved.error.message, resolved.error.errors);
      }
      assigneeId = resolved.id;
      assigneeModel = resolved.model;
    } else if (lead && lead.assignedSalesExecutive) {
      assigneeId = lead.assignedSalesExecutive;
      assigneeModel = lead.assignedToModel || 'User';
    } else if (customer && customer.assignedSalesExecutive) {
      assigneeId = customer.assignedSalesExecutive;
      assigneeModel = customer.assignedToModel || 'User';
    } else {
      assigneeId = req.user._id;
      assigneeModel = 'User';
    }

    const followUp = await FollowUp.create({
      leadId: lead ? lead._id : null,
      customerId: customer ? customer._id : null,
      assignedSalesExecutive: assigneeId,
      assignedToModel: assigneeModel,
      followUpDate: new Date(followUpDate),
      followUpTime: followUpTime || '',
      followUpType: followUpType || 'Phone Call',
      discussionNotes,
      followUpStatus: followUpStatus || 'Pending',
      outcome: outcome || '',
      nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null,
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    if (lead) {
      if (nextFollowUpDate) {
        lead.nextFollowUpDate = new Date(nextFollowUpDate);
      }
      if (lead.leadStatus === 'New') {
        lead.leadStatus = 'Contacted';
      }
      lead.updatedBy = req.user._id;
      await lead.save();
    }

    const targetLabel = lead ? `lead '${lead.customerName}'` : `customer '${customer.customerName}'`;
    await recordActivity({
      activityType: followUp.followUpStatus === 'Completed' ? 'FOLLOWUP_COMPLETED' : 'FOLLOWUP_CREATED',
      description: `${followUp.followUpType} follow-up ${followUp.followUpStatus === 'Completed' ? 'completed' : 'scheduled'} for ${targetLabel}`,
      leadId: lead ? lead._id : null,
      customerId: customer ? customer._id : null,
      followUpId: followUp._id,
      performedBy: req.user._id,
      metadata: { followUpType: followUp.followUpType, followUpStatus: followUp.followUpStatus }
    });

    const populatedFollowUp = await FollowUp.findById(followUp._id)
      .populate('leadId', 'customerName companyName phoneNumber email leadStatus')
      .populate('customerId', 'customerName companyName phoneNumber email customerStatus')
      .populate('assignedSalesExecutive', 'name email role designation isActive');

    return sendSuccess(res, 201, 'Follow-up created successfully', populatedFollowUp);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all follow-ups for a specific Lead
 * @route   GET /api/followups/lead/:leadId
 * @access  Private
 */
const getFollowUpsByLead = async (req, res, next) => {
  try {
    const { leadId } = req.params;

    const lead = await Lead.findById(leadId).select('customerName companyName phoneNumber assignedSalesExecutive createdBy');
    if (!lead) {
      return sendError(res, 404, `Lead with ID '${leadId}' not found`);
    }

    if (!(await canAccessAssignedRecord(req.user, lead))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to access follow-ups for this lead');
    }

    const now = new Date();
    const followUps = await FollowUp.find({ leadId })
      .populate('assignedSalesExecutive', 'name email role designation')
      .sort({ followUpDate: -1, createdAt: -1 })
      .lean();

    const enriched = followUps.map((f) => ({
      ...f,
      isOverdue: f.followUpStatus === 'Pending' && new Date(f.followUpDate) < now
    }));

    return sendSuccess(res, 200, `Follow-up history retrieved for lead '${lead.customerName}'`, {
      lead,
      totalFollowUps: enriched.length,
      history: enriched
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single Follow-up by ID
 * @route   GET /api/followups/:id
 * @access  Private
 */
const getFollowUpById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const followUp = await FollowUp.findById(id)
      .populate('leadId', 'customerName companyName phoneNumber email leadStatus assignedSalesExecutive')
      .populate('customerId', 'customerName companyName phoneNumber email customerStatus assignedSalesExecutive')
      .populate('assignedSalesExecutive', 'name email role designation isActive')
      .lean();

    if (!followUp) {
      return sendError(res, 404, `Follow-up not found with ID: ${id}`);
    }

    const allowed = await canAccessFollowUp(req.user, followUp);
    if (!allowed) {
      return sendError(res, 403, 'Forbidden: You do not have permission to access this follow-up');
    }

    const isOverdue = followUp.followUpStatus === 'Pending' && new Date(followUp.followUpDate) < new Date();

    return sendSuccess(res, 200, 'Follow-up retrieved successfully', {
      ...followUp,
      isOverdue
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all follow-ups with pagination, filtering, overdue flag, and RBAC scoping
 * @route   GET /api/followups
 * @access  Private
 * @query   page, limit, status, leadId, customerId, executive, date, startDate, endDate, overdue
 */
const getFollowUps = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const {
      status,
      followUpStatus,
      leadId,
      customerId,
      executive,
      assignedSalesExecutive,
      date,
      startDate,
      endDate,
      overdue
    } = req.query;

    const filterParts = [];
    const now = new Date();

    // RBAC Ownership:
    // - Sales Executives only see follow-ups tied to themselves or their leads/customers
    // - Managers only see follow-ups tied to their authorized team
    if (req.user.role === 'sales_executive') {
      const targetExecutive = executive || assignedSalesExecutive;
      if (targetExecutive && targetExecutive.trim() !== req.user._id.toString()) {
        return sendError(res, 403, 'Forbidden: Sales executives can only view their own follow-ups');
      }
      const [myLeadIds, myCustomerIds] = await Promise.all([
        Lead.find({ assignedSalesExecutive: req.user._id }).distinct('_id'),
        Customer.find({ assignedSalesExecutive: req.user._id }).distinct('_id')
      ]);

      filterParts.push({
        $or: [
          { assignedSalesExecutive: req.user._id },
          { createdBy: req.user._id },
          ...(myLeadIds.length > 0 ? [{ leadId: { $in: myLeadIds } }] : []),
          ...(myCustomerIds.length > 0 ? [{ customerId: { $in: myCustomerIds } }] : [])
        ]
      });
    } else if (req.user.role === 'manager') {
      const teamIds = await getAuthorizedTeamIds(req.user);
      const teamRecordFilter = buildTeamRecordFilter(teamIds);
      const [teamLeadIds, teamCustomerIds] = await Promise.all([
        Lead.find(teamRecordFilter).distinct('_id'),
        Customer.find(teamRecordFilter).distinct('_id')
      ]);

      const targetExecutive = executive || assignedSalesExecutive;
      if (targetExecutive && targetExecutive.trim() !== '') {
        const allowed = await isUserInAuthorizedScope(req.user, targetExecutive.trim(), teamIds);
        if (!allowed) {
          return sendError(res, 403, 'Forbidden: Requested executive is outside your authorized team');
        }
        filterParts.push({ assignedSalesExecutive: targetExecutive.trim() });
      } else {
        filterParts.push({
          $or: [
            { assignedSalesExecutive: { $in: teamIds } },
            { assignedSalesExecutive: null, createdBy: { $in: teamIds } },
            ...(teamLeadIds.length > 0 ? [{ leadId: { $in: teamLeadIds } }] : []),
            ...(teamCustomerIds.length > 0 ? [{ customerId: { $in: teamCustomerIds } }] : [])
          ]
        });
      }
    } else {
      const targetExecutive = executive || assignedSalesExecutive;
      if (targetExecutive && targetExecutive.trim() !== '') {
        filterParts.push({ assignedSalesExecutive: targetExecutive.trim() });
      }
    }

    const targetStatus = status || followUpStatus;
    if (targetStatus && targetStatus.trim() !== '') {
      filterParts.push({ followUpStatus: targetStatus.trim() });
    }

    if (leadId && leadId.trim() !== '') {
      filterParts.push({ leadId: leadId.trim() });
    }

    if (customerId && customerId.trim() !== '') {
      filterParts.push({ customerId: customerId.trim() });
    }

    if (overdue === 'true') {
      filterParts.push({ followUpStatus: 'Pending', followUpDate: { $lt: now } });
    } else if (date && date.trim() !== '') {
      const dayStart = new Date(date.trim());
      dayStart.setUTCHours(0, 0, 0, 0);
      const dayEnd = new Date(date.trim());
      dayEnd.setUTCHours(23, 59, 59, 999);
      filterParts.push({ followUpDate: { $gte: dayStart, $lte: dayEnd } });
    } else if (startDate || endDate) {
      const dateCond = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setUTCHours(0, 0, 0, 0);
        dateCond.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setUTCHours(23, 59, 59, 999);
        dateCond.$lte = end;
      }
      filterParts.push({ followUpDate: dateCond });
    }

    const filter = filterParts.length === 0 ? {} : filterParts.length === 1 ? filterParts[0] : { $and: filterParts };

    const [followUps, totalCount] = await Promise.all([
      FollowUp.find(filter)
        .populate('leadId', 'customerName companyName phoneNumber email leadStatus')
        .populate('customerId', 'customerName companyName phoneNumber email customerStatus')
        .populate('assignedSalesExecutive', 'name email role designation isActive')
        .sort({ followUpDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      FollowUp.countDocuments(filter)
    ]);

    const enrichedFollowUps = followUps.map((f) => ({
      ...f,
      isOverdue: f.followUpStatus === 'Pending' && new Date(f.followUpDate) < now
    }));

    const totalPages = Math.ceil(totalCount / limit) || 1;

    return sendSuccess(res, 200, 'Follow-ups retrieved successfully', enrichedFollowUps, {
      totalRecords: totalCount,
      currentPage: page,
      totalPages,
      limit,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a Follow-up
 * @route   PUT /api/followups/:id
 * @access  Private
 */
const updateFollowUp = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      followUpDate,
      followUpTime,
      followUpType,
      discussionNotes,
      followUpStatus,
      outcome,
      assignedSalesExecutive,
      nextFollowUpDate
    } = req.body;

    const followUp = await FollowUp.findById(id);
    if (!followUp) {
      return sendError(res, 404, `Follow-up not found with ID: ${id}`);
    }

    const allowed = await canAccessFollowUp(req.user, followUp);
    if (!allowed) {
      return sendError(res, 403, 'Forbidden: You do not have permission to update this follow-up');
    }

    const previousStatus = followUp.followUpStatus;

    if (assignedSalesExecutive !== undefined) {
      if (req.user.role === 'sales_executive') {
        const currentAssignee = followUp.assignedSalesExecutive ? followUp.assignedSalesExecutive.toString() : null;
        if ((assignedSalesExecutive || null) !== currentAssignee) {
          return sendError(res, 403, 'Forbidden: Sales executives cannot reassign follow-ups');
        }
      } else if (assignedSalesExecutive) {
        const resolved = await resolveAssignee(assignedSalesExecutive, req.user);
        if (resolved.error) {
          return sendError(res, resolved.error.statusCode, resolved.error.message, resolved.error.errors);
        }
        followUp.assignedSalesExecutive = resolved.id;
        followUp.assignedToModel = resolved.model;
      }
    }

    if (followUpDate !== undefined) followUp.followUpDate = new Date(followUpDate);
    if (followUpTime !== undefined) followUp.followUpTime = followUpTime;
    if (followUpType !== undefined) followUp.followUpType = followUpType;
    if (discussionNotes !== undefined) followUp.discussionNotes = discussionNotes;
    if (followUpStatus !== undefined) followUp.followUpStatus = followUpStatus;
    if (outcome !== undefined) followUp.outcome = outcome;
    if (nextFollowUpDate !== undefined) {
      followUp.nextFollowUpDate = nextFollowUpDate ? new Date(nextFollowUpDate) : null;
      if (followUp.leadId) {
        await Lead.findByIdAndUpdate(followUp.leadId, {
          nextFollowUpDate: followUp.nextFollowUpDate,
          updatedBy: req.user._id
        });
      }
    }
    followUp.updatedBy = req.user._id;

    const updatedFollowUp = await followUp.save();

    await recordActivity({
      activityType:
        followUpStatus === 'Completed' && previousStatus !== 'Completed'
          ? 'FOLLOWUP_COMPLETED'
          : 'FOLLOWUP_UPDATED',
      description: `Follow-up ${followUpStatus === 'Completed' ? 'marked completed' : 'updated'}`,
      leadId: followUp.leadId,
      customerId: followUp.customerId,
      followUpId: followUp._id,
      performedBy: req.user._id,
      metadata: { previousStatus, newStatus: followUp.followUpStatus }
    });

    const populated = await FollowUp.findById(updatedFollowUp._id)
      .populate('leadId', 'customerName companyName phoneNumber email leadStatus')
      .populate('customerId', 'customerName companyName phoneNumber email customerStatus')
      .populate('assignedSalesExecutive', 'name email role designation isActive');

    return sendSuccess(res, 200, 'Follow-up updated successfully', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Mark a Follow-up as Completed
 * @route   PATCH /api/followups/:id/complete
 * @access  Private
 */
const completeFollowUp = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { outcome, discussionNotes, nextFollowUpDate } = req.body || {};

    const followUp = await FollowUp.findById(id);
    if (!followUp) {
      return sendError(res, 404, `Follow-up not found with ID: ${id}`);
    }

    const allowed = await canAccessFollowUp(req.user, followUp);
    if (!allowed) {
      return sendError(res, 403, 'Forbidden: You do not have permission to complete this follow-up');
    }

    followUp.followUpStatus = 'Completed';
    if (outcome !== undefined) followUp.outcome = outcome;
    if (discussionNotes !== undefined) followUp.discussionNotes = discussionNotes;
    if (nextFollowUpDate !== undefined) {
      followUp.nextFollowUpDate = nextFollowUpDate ? new Date(nextFollowUpDate) : null;
      if (followUp.leadId) {
        await Lead.findByIdAndUpdate(followUp.leadId, {
          nextFollowUpDate: followUp.nextFollowUpDate,
          updatedBy: req.user._id
        });
      }
    }
    followUp.updatedBy = req.user._id;
    await followUp.save();

    await recordActivity({
      activityType: 'FOLLOWUP_COMPLETED',
      description: `${followUp.followUpType} follow-up completed`,
      leadId: followUp.leadId,
      customerId: followUp.customerId,
      followUpId: followUp._id,
      performedBy: req.user._id,
      metadata: { outcome: followUp.outcome }
    });

    const populated = await FollowUp.findById(followUp._id)
      .populate('leadId', 'customerName companyName phoneNumber email leadStatus')
      .populate('customerId', 'customerName companyName phoneNumber email customerStatus')
      .populate('assignedSalesExecutive', 'name email role designation isActive');

    return sendSuccess(res, 200, 'Follow-up marked as completed', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a Follow-up
 * @route   DELETE /api/followups/:id
 * @access  Private
 */
const deleteFollowUp = async (req, res, next) => {
  try {
    const { id } = req.params;

    const followUp = await FollowUp.findById(id);
    if (!followUp) {
      return sendError(res, 404, `Follow-up not found with ID: ${id}`);
    }

    const allowed = await canAccessFollowUp(req.user, followUp);
    if (!allowed) {
      return sendError(res, 403, 'Forbidden: You do not have permission to delete this follow-up');
    }

    await FollowUp.findByIdAndDelete(id);

    await recordActivity({
      activityType: 'FOLLOWUP_DELETED',
      description: `${followUp.followUpType} follow-up deleted`,
      leadId: followUp.leadId,
      customerId: followUp.customerId,
      performedBy: req.user._id,
      metadata: { deletedFollowUpId: id }
    });

    return sendSuccess(res, 200, 'Follow-up deleted successfully', {
      deletedId: id
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createFollowUp,
  getFollowUpsByLead,
  getFollowUpById,
  getFollowUps,
  updateFollowUp,
  completeFollowUp,
  deleteFollowUp
};
