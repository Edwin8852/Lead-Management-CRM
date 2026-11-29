const { Activity } = require('../models/Activity');
const { Lead } = require('../models/Lead');
const { Customer } = require('../models/Customer');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const {
  getAuthorizedTeamIds,
  buildTeamRecordFilter,
  canAccessAssignedRecord,
  isUserInAuthorizedScope
} = require('../utils/assigneeHelper');

/**
 * @desc    Record a manual CRM Activity (e.g., call/meeting note)
 * @route   POST /api/activities
 * @access  Private
 */
const createActivity = async (req, res, next) => {
  try {
    const { activityType, description, leadId, customerId, followUpId, metadata } = req.body;

    if (leadId) {
      const lead = await Lead.findById(leadId).select('assignedSalesExecutive createdBy');
      if (!lead) {
        return sendError(res, 404, `Lead not found with ID: ${leadId}`);
      }
      if (!(await canAccessAssignedRecord(req.user, lead))) {
        return sendError(res, 403, 'Forbidden: Cannot record activity on another team or executive\'s lead');
      }
    }

    if (customerId) {
      const customer = await Customer.findById(customerId).select('assignedSalesExecutive createdBy');
      if (!customer) {
        return sendError(res, 404, `Customer not found with ID: ${customerId}`);
      }
      if (!(await canAccessAssignedRecord(req.user, customer))) {
        return sendError(res, 403, 'Forbidden: Cannot record activity on another team or executive\'s customer');
      }
    }

    const activity = await Activity.create({
      activityType: activityType || 'OTHER',
      description,
      leadId: leadId || null,
      customerId: customerId || null,
      followUpId: followUpId || null,
      performedBy: req.user._id,
      metadata: metadata || {}
    });

    const populated = await Activity.findById(activity._id)
      .populate('performedBy', 'name email role')
      .populate('leadId', 'customerName companyName leadStatus')
      .populate('customerId', 'customerName companyName customerStatus');

    return sendSuccess(res, 201, 'Activity recorded successfully', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get CRM Activity Logs with filtering, pagination, and RBAC scoping
 * @route   GET /api/activities
 * @access  Private
 */
const getActivities = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const { userId, performedBy, leadId, customerId, activityType, startDate, endDate } = req.query;

    const filterParts = [];

    if (req.user.role === 'sales_executive') {
      const [myLeadIds, myCustomerIds] = await Promise.all([
        Lead.find({ assignedSalesExecutive: req.user._id }).distinct('_id'),
        Customer.find({ assignedSalesExecutive: req.user._id }).distinct('_id')
      ]);

      filterParts.push({
        $or: [
          { performedBy: req.user._id },
          { 'metadata.assignedTo': req.user._id },
          ...(myLeadIds.length > 0 ? [{ leadId: { $in: myLeadIds } }] : []),
          ...(myCustomerIds.length > 0 ? [{ customerId: { $in: myCustomerIds } }] : [])
        ]
      });
    } else if (req.user.role === 'manager') {
      // Managers monitor ONLY activities performed by or linked to their authorized team (excluding Admin user-mgmt logs)
      const teamIds = await getAuthorizedTeamIds(req.user);
      const teamRecordFilter = buildTeamRecordFilter(teamIds);
      const [teamLeadIds, teamCustomerIds] = await Promise.all([
        Lead.find(teamRecordFilter).distinct('_id'),
        Customer.find(teamRecordFilter).distinct('_id')
      ]);

      filterParts.push({ activityType: { $nin: ['USER_CREATED', 'USER_UPDATED', 'USER_DELETED'] } });
      filterParts.push({
        $or: [
          { performedBy: { $in: teamIds } },
          ...(teamLeadIds.length > 0 ? [{ leadId: { $in: teamLeadIds } }] : []),
          ...(teamCustomerIds.length > 0 ? [{ customerId: { $in: teamCustomerIds } }] : [])
        ]
      });
    }

    const targetUser = userId || performedBy;
    if (targetUser && targetUser.trim() !== '') {
      if (req.user.role === 'sales_executive' && targetUser.trim() !== req.user._id.toString()) {
        return sendError(res, 403, 'Forbidden: Sales executives cannot inspect other users\' activity logs');
      }
      if (req.user.role === 'manager') {
        const allowed = await isUserInAuthorizedScope(req.user, targetUser.trim());
        if (!allowed) {
          return sendError(res, 403, 'Forbidden: Managers cannot inspect activity logs outside their authorized team');
        }
      }
      filterParts.push({ performedBy: targetUser.trim() });
    }

    if (leadId && leadId.trim() !== '') {
      filterParts.push({ leadId: leadId.trim() });
    }

    if (customerId && customerId.trim() !== '') {
      filterParts.push({ customerId: customerId.trim() });
    }

    if (activityType && activityType.trim() !== '') {
      if (req.user.role !== 'admin' && ['USER_CREATED', 'USER_UPDATED', 'USER_DELETED'].includes(activityType.trim())) {
        return sendError(res, 403, 'Forbidden: Only administrators can inspect user management audit logs');
      }
      filterParts.push({ activityType: activityType.trim() });
    }

    if (startDate || endDate) {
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
      filterParts.push({ createdAt: dateCond });
    }

    const filter = filterParts.length === 0 ? {} : filterParts.length === 1 ? filterParts[0] : { $and: filterParts };

    const [activities, totalCount] = await Promise.all([
      Activity.find(filter)
        .populate('performedBy', 'name email role')
        .populate('leadId', 'customerName companyName leadStatus')
        .populate('customerId', 'customerName companyName customerStatus')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Activity.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalCount / limit) || 1;

    return sendSuccess(res, 200, 'Activities retrieved successfully', activities, {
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
 * @desc    Get single Activity by ID
 * @route   GET /api/activities/:id
 * @access  Private
 */
const getActivityById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const activity = await Activity.findById(id)
      .populate('performedBy', 'name email role userCode')
      .populate('leadId', 'customerName companyName leadStatus assignedSalesExecutive createdBy')
      .populate('customerId', 'customerName companyName customerStatus assignedSalesExecutive createdBy')
      .lean();

    if (!activity) {
      return sendError(res, 404, `Activity not found with ID: ${id}`);
    }

    if (req.user.role !== 'admin' && ['USER_CREATED', 'USER_UPDATED', 'USER_DELETED'].includes(activity.activityType)) {
      return sendError(res, 403, 'Forbidden: Managers and executives cannot inspect admin user management logs');
    }

    if (req.user.role === 'manager') {
      const teamIds = await getAuthorizedTeamIds(req.user);
      const idSet = new Set(teamIds.map((tid) => tid.toString()));
      const performedByTeam = activity.performedBy && idSet.has(activity.performedBy._id.toString());
      const ownsLead = activity.leadId && (await canAccessAssignedRecord(req.user, activity.leadId, teamIds));
      const ownsCustomer =
        activity.customerId && (await canAccessAssignedRecord(req.user, activity.customerId, teamIds));
      if (!performedByTeam && !ownsLead && !ownsCustomer) {
        return sendError(res, 403, 'Forbidden: You do not have permission to view this activity');
      }
    } else if (req.user.role === 'sales_executive') {
      const performedByMe = activity.performedBy && activity.performedBy._id.toString() === req.user._id.toString();
      const assignedToMe =
        activity.metadata?.assignedTo && activity.metadata.assignedTo.toString() === req.user._id.toString();
      const ownsLead = activity.leadId && (await canAccessAssignedRecord(req.user, activity.leadId));
      const ownsCustomer = activity.customerId && (await canAccessAssignedRecord(req.user, activity.customerId));
      if (!performedByMe && !assignedToMe && !ownsLead && !ownsCustomer) {
        return sendError(res, 403, 'Forbidden: You do not have permission to view this activity');
      }
    }

    return sendSuccess(res, 200, 'Activity retrieved successfully', activity);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Protect audit integrity by rejecting modifications/deletions
 * @route   PUT/PATCH/DELETE /api/activities/:id
 * @access  Private (Blocked for audit integrity)
 */
const rejectAuditModification = (req, res) => {
  return sendError(
    res,
    403,
    'Audit integrity protection: Activity records are immutable and cannot be modified or deleted'
  );
};

module.exports = {
  createActivity,
  getActivities,
  getActivityById,
  rejectAuditModification
};
