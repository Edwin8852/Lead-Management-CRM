const { Lead } = require('../models/Lead');
const { FollowUp } = require('../models/FollowUp');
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
 * @desc    Create a new Lead
 * @route   POST /api/leads
 * @access  Private (Admin, Manager, Sales Executive)
 */
const createLead = async (req, res, next) => {
  try {
    const {
      customerName,
      companyName,
      email,
      phoneNumber,
      leadSource,
      interestedService,
      leadStatus,
      priority,
      assignedSalesExecutive,
      notes,
      nextFollowUpDate
    } = req.body;

    let assigneeId = null;
    let assigneeModel = 'User';

    if (req.user.role === 'sales_executive') {
      // Sales Executive cannot assign leads to other users
      if (assignedSalesExecutive && assignedSalesExecutive.toString() !== req.user._id.toString()) {
        return sendError(res, 403, 'Forbidden: Sales executives cannot assign leads to other users');
      }
      assigneeId = req.user._id;
      assigneeModel = 'User';
    } else if (assignedSalesExecutive) {
      const resolved = await resolveAssignee(assignedSalesExecutive, req.user);
      if (resolved.error) {
        return sendError(res, resolved.error.statusCode, resolved.error.message, resolved.error.errors);
      }
      assigneeId = resolved.id;
      assigneeModel = resolved.model;
    } else if (req.user.role === 'manager') {
      // Unassigned lead created by a Manager belongs to their team via createdBy, or remains assignable within team
      assigneeId = null;
    }

    const lead = await Lead.create({
      customerName,
      companyName: companyName || '',
      email: email || '',
      phoneNumber,
      leadSource: leadSource || 'Other',
      interestedService: interestedService || '',
      leadStatus: leadStatus || 'New',
      priority: priority || 'Medium',
      assignedSalesExecutive: assigneeId,
      assignedToModel: assigneeModel,
      notes: notes || '',
      nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null,
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    await recordActivity({
      activityType: 'LEAD_CREATED',
      description: `Lead '${lead.customerName}' created`,
      leadId: lead._id,
      performedBy: req.user._id,
      metadata: { leadStatus: lead.leadStatus, leadSource: lead.leadSource, priority: lead.priority }
    });

    if (assigneeId) {
      await recordActivity({
        activityType: 'LEAD_ASSIGNED',
        description: `Lead '${lead.customerName}' assigned`,
        leadId: lead._id,
        performedBy: req.user._id,
        metadata: { assignedSalesExecutive: assigneeId, assignedToModel: assigneeModel }
      });
    }

    const populatedLead = await Lead.findById(lead._id)
      .populate('assignedSalesExecutive', 'name email role designation isActive')
      .populate('createdBy', 'name email role');

    return sendSuccess(res, 201, 'Lead created successfully', populatedLead);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all Leads with pagination, search, filter, sorting, and RBAC scoping
 * @route   GET /api/leads
 * @access  Private
 * @query   page, limit, search, status, source, priority, executive, sortBy, sort
 */
const getLeads = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const {
      search,
      status,
      leadStatus,
      source,
      leadSource,
      priority,
      executive,
      assignedSalesExecutive,
      sortBy = 'createdAt',
      sort = 'desc'
    } = req.query;

    const filterParts = [];

    // RBAC Ownership:
    // - Sales Executives see only leads assigned to them
    // - Managers see only leads belonging to their authorized team
    if (req.user.role === 'sales_executive') {
      const targetExecutive = executive || assignedSalesExecutive;
      if (targetExecutive && targetExecutive.trim() !== req.user._id.toString()) {
        return sendError(res, 403, 'Forbidden: Sales executives can only view their own leads');
      }
      filterParts.push({ assignedSalesExecutive: req.user._id });
    } else if (req.user.role === 'manager') {
      const teamIds = await getAuthorizedTeamIds(req.user);
      filterParts.push(buildTeamRecordFilter(teamIds));

      const targetExecutive = executive || assignedSalesExecutive;
      if (targetExecutive && targetExecutive.trim() !== '') {
        const allowed = await isUserInAuthorizedScope(req.user, targetExecutive.trim(), teamIds);
        if (!allowed) {
          return sendError(res, 403, 'Forbidden: Requested executive is outside your authorized team');
        }
        filterParts.push({ assignedSalesExecutive: targetExecutive.trim() });
      }
    } else {
      const targetExecutive = executive || assignedSalesExecutive;
      if (targetExecutive && targetExecutive.trim() !== '') {
        filterParts.push({ assignedSalesExecutive: targetExecutive.trim() });
      }
    }

    // Multi-field search (customerName, companyName, email, phoneNumber)
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      filterParts.push({
        $or: [
          { customerName: searchRegex },
          { companyName: searchRegex },
          { email: searchRegex },
          { phoneNumber: searchRegex }
        ]
      });
    }

    // Filter by lead status
    const targetStatus = status || leadStatus;
    if (targetStatus && targetStatus.trim() !== '') {
      filterParts.push({ leadStatus: targetStatus.trim() });
    }

    // Filter by lead source
    const targetSource = source || leadSource;
    if (targetSource && targetSource.trim() !== '') {
      filterParts.push({ leadSource: targetSource.trim() });
    }

    // Filter by priority
    if (priority && priority.trim() !== '') {
      filterParts.push({ priority: priority.trim() });
    }

    const filter = filterParts.length === 0 ? {} : filterParts.length === 1 ? filterParts[0] : { $and: filterParts };

    // Sorting configuration
    const sortOrder = sort.toLowerCase() === 'asc' ? 1 : -1;
    const allowedSortFields = ['createdAt', 'updatedAt', 'customerName', 'nextFollowUpDate', 'priority'];
    const selectedSortField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    const sortOptions = { [selectedSortField]: sortOrder };

    const [leads, totalCount] = await Promise.all([
      Lead.find(filter)
        .populate('assignedSalesExecutive', 'name email role designation isActive')
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .lean(),
      Lead.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalCount / limit) || 1;

    const paginationMeta = {
      totalRecords: totalCount,
      currentPage: page,
      totalPages,
      limit,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1
    };

    return sendSuccess(res, 200, 'Leads retrieved successfully', leads, paginationMeta);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single Lead by ID with full follow-up history
 * @route   GET /api/leads/:id
 * @access  Private
 */
const getLeadById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const lead = await Lead.findById(id)
      .populate('assignedSalesExecutive', 'name email role designation isActive')
      .populate('createdBy', 'name email role')
      .populate('updatedBy', 'name email role')
      .lean();

    if (!lead) {
      return sendError(res, 404, `Lead not found with ID: ${id}`);
    }

    if (!(await canAccessAssignedRecord(req.user, lead))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to access this lead');
    }

    const followUpHistory = await FollowUp.find({ leadId: id })
      .sort({ followUpDate: -1, createdAt: -1 })
      .lean();

    return sendSuccess(res, 200, 'Lead details retrieved successfully', {
      ...lead,
      followUpHistory,
      totalFollowUps: followUpHistory.length
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update an existing Lead
 * @route   PUT /api/leads/:id
 * @access  Private
 */
const updateLead = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      customerName,
      companyName,
      email,
      phoneNumber,
      leadSource,
      interestedService,
      leadStatus,
      priority,
      assignedSalesExecutive,
      notes,
      nextFollowUpDate
    } = req.body;

    const lead = await Lead.findById(id);
    if (!lead) {
      return sendError(res, 404, `Lead not found with ID: ${id}`);
    }

    if (!(await canAccessAssignedRecord(req.user, lead))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to update this lead');
    }

    const previousStatus = lead.leadStatus;
    const previousAssignee = lead.assignedSalesExecutive ? lead.assignedSalesExecutive.toString() : null;

    // Handle assignment updates
    if (assignedSalesExecutive !== undefined) {
      if (req.user.role === 'sales_executive') {
        const requestedId = assignedSalesExecutive ? assignedSalesExecutive.toString() : null;
        if (requestedId !== previousAssignee) {
          return sendError(res, 403, 'Forbidden: Sales executives cannot reassign leads');
        }
      } else if (assignedSalesExecutive === null || assignedSalesExecutive === '') {
        lead.assignedSalesExecutive = null;
        lead.assignedToModel = 'User';
      } else {
        const resolved = await resolveAssignee(assignedSalesExecutive, req.user);
        if (resolved.error) {
          return sendError(res, resolved.error.statusCode, resolved.error.message, resolved.error.errors);
        }
        lead.assignedSalesExecutive = resolved.id;
        lead.assignedToModel = resolved.model;
      }
    }

    if (customerName !== undefined) lead.customerName = customerName;
    if (companyName !== undefined) lead.companyName = companyName;
    if (email !== undefined) lead.email = email;
    if (phoneNumber !== undefined) lead.phoneNumber = phoneNumber;
    if (leadSource !== undefined) lead.leadSource = leadSource;
    if (interestedService !== undefined) lead.interestedService = interestedService;
    if (leadStatus !== undefined) lead.leadStatus = leadStatus;
    if (priority !== undefined) lead.priority = priority;
    if (notes !== undefined) lead.notes = notes;
    if (nextFollowUpDate !== undefined) {
      lead.nextFollowUpDate = nextFollowUpDate ? new Date(nextFollowUpDate) : null;
    }
    lead.updatedBy = req.user._id;

    const updatedLead = await lead.save();

    // Record granular activities
    if (leadStatus !== undefined && leadStatus !== previousStatus) {
      await recordActivity({
        activityType: 'LEAD_STATUS_CHANGED',
        description: `Lead '${lead.customerName}' status changed from '${previousStatus}' to '${leadStatus}'`,
        leadId: lead._id,
        performedBy: req.user._id,
        metadata: { from: previousStatus, to: leadStatus }
      });
    } else if (
      lead.assignedSalesExecutive &&
      lead.assignedSalesExecutive.toString() !== previousAssignee
    ) {
      await recordActivity({
        activityType: 'LEAD_ASSIGNED',
        description: `Lead '${lead.customerName}' reassigned`,
        leadId: lead._id,
        performedBy: req.user._id,
        metadata: { previousAssignee, newAssignee: lead.assignedSalesExecutive }
      });
    } else {
      await recordActivity({
        activityType: 'LEAD_UPDATED',
        description: `Lead '${lead.customerName}' updated`,
        leadId: lead._id,
        performedBy: req.user._id
      });
    }

    const populated = await Lead.findById(updatedLead._id)
      .populate('assignedSalesExecutive', 'name email role designation isActive')
      .populate('updatedBy', 'name email role');

    return sendSuccess(res, 200, 'Lead updated successfully', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Assign or Reassign a Lead to a Manager / Sales Executive
 * @route   PATCH /api/leads/:id/assign
 * @access  Private (Admin & Manager Only)
 */
const assignLead = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { assignedSalesExecutive } = req.body;

    const lead = await Lead.findById(id);
    if (!lead) {
      return sendError(res, 404, `Lead not found with ID: ${id}`);
    }

    if (!(await canAccessAssignedRecord(req.user, lead))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to assign this lead');
    }

    const resolved = await resolveAssignee(assignedSalesExecutive, req.user);
    if (resolved.error) {
      return sendError(res, resolved.error.statusCode, resolved.error.message, resolved.error.errors);
    }

    const previousAssignee = lead.assignedSalesExecutive ? lead.assignedSalesExecutive.toString() : null;
    lead.assignedSalesExecutive = resolved.id;
    lead.assignedToModel = resolved.model;
    lead.updatedBy = req.user._id;
    await lead.save();

    await recordActivity({
      activityType: 'LEAD_ASSIGNED',
      description: `Lead '${lead.customerName}' assigned to '${resolved.doc.name}'`,
      leadId: lead._id,
      performedBy: req.user._id,
      metadata: { previousAssignee, newAssignee: resolved.id, assigneeName: resolved.doc.name }
    });

    const populated = await Lead.findById(lead._id).populate(
      'assignedSalesExecutive',
      'name email role designation isActive'
    );

    return sendSuccess(res, 200, 'Lead assigned successfully', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update Lead Status
 * @route   PATCH /api/leads/:id/status
 * @access  Private
 */
const updateLeadStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { leadStatus } = req.body;

    const lead = await Lead.findById(id);
    if (!lead) {
      return sendError(res, 404, `Lead not found with ID: ${id}`);
    }

    if (!(await canAccessAssignedRecord(req.user, lead))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to update this lead');
    }

    const previousStatus = lead.leadStatus;
    lead.leadStatus = leadStatus;
    lead.updatedBy = req.user._id;
    await lead.save();

    if (previousStatus !== leadStatus) {
      await recordActivity({
        activityType: 'LEAD_STATUS_CHANGED',
        description: `Lead '${lead.customerName}' status changed from '${previousStatus}' to '${leadStatus}'`,
        leadId: lead._id,
        performedBy: req.user._id,
        metadata: { from: previousStatus, to: leadStatus }
      });
    }

    const populated = await Lead.findById(lead._id).populate(
      'assignedSalesExecutive',
      'name email role designation isActive'
    );

    return sendSuccess(res, 200, 'Lead status updated successfully', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a Lead and handle associated follow-up history
 * @route   DELETE /api/leads/:id
 * @access  Private (Admin & Manager Only)
 */
const deleteLead = async (req, res, next) => {
  try {
    const { id } = req.params;

    const lead = await Lead.findById(id);
    if (!lead) {
      return sendError(res, 404, `Lead not found with ID: ${id}`);
    }

    if (!(await canAccessAssignedRecord(req.user, lead))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to delete this lead');
    }

    // Cascading deletion: remove all associated follow-ups to maintain database integrity
    const deletedFollowUpsResult = await FollowUp.deleteMany({ leadId: id });
    await Lead.findByIdAndDelete(id);

    await recordActivity({
      activityType: 'LEAD_DELETED',
      description: `Lead '${lead.customerName}' deleted (${deletedFollowUpsResult.deletedCount} follow-ups removed)`,
      performedBy: req.user._id,
      metadata: { deletedLeadId: id, deletedFollowUpsCount: deletedFollowUpsResult.deletedCount }
    });

    return sendSuccess(res, 200, 'Lead and associated follow-up history deleted successfully', {
      deletedLeadId: id,
      deletedFollowUpsCount: deletedFollowUpsResult.deletedCount
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createLead,
  getLeads,
  getLeadById,
  updateLead,
  assignLead,
  updateLeadStatus,
  deleteLead
};
