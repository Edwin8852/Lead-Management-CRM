const { Lead, LEAD_STATUS } = require('../models/Lead');
const { Customer } = require('../models/Customer');
const { FollowUp } = require('../models/FollowUp');
const { Task } = require('../models/Task');
const { User } = require('../models/User');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { getAuthorizedTeamIds, buildTeamRecordFilter } = require('../utils/assigneeHelper');

/**
 * Helper: Builds strictly enforced role-based scope filters and optional date-range filters.
 * - admin: organization-wide
 * - manager: authorized team only ([manager._id, ...teamSalesExecIds])
 * - sales_executive: personal assigned records only
 */
const buildScopeFilters = async (user, query = {}) => {
  const { startDate, endDate } = query;

  let dateFilter = null;
  if (startDate || endDate) {
    dateFilter = {};
    if (startDate) {
      const start = new Date(startDate);
      if (Number.isNaN(start.getTime())) {
        return { error: 'Invalid startDate format' };
      }
      start.setUTCHours(0, 0, 0, 0);
      dateFilter.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      if (Number.isNaN(end.getTime())) {
        return { error: 'Invalid endDate format' };
      }
      end.setUTCHours(23, 59, 59, 999);
      dateFilter.$lte = end;
    }
  }

  let leadScope = {};
  let customerScope = {};
  let followUpFilter = {};
  let taskFilter = {};
  let teamIds = null;

  if (user.role === 'sales_executive') {
    leadScope = { assignedSalesExecutive: user._id };
    customerScope = { assignedSalesExecutive: user._id };
    taskFilter = { assignedTo: user._id };
    const [myLeadIds, myCustomerIds] = await Promise.all([
      Lead.find(leadScope).distinct('_id'),
      Customer.find(customerScope).distinct('_id')
    ]);
    followUpFilter = {
      $or: [
        { assignedSalesExecutive: user._id },
        { createdBy: user._id },
        ...(myLeadIds.length > 0 ? [{ leadId: { $in: myLeadIds } }] : []),
        ...(myCustomerIds.length > 0 ? [{ customerId: { $in: myCustomerIds } }] : [])
      ]
    };
  } else if (user.role === 'manager') {
    teamIds = await getAuthorizedTeamIds(user);
    const teamFilter = buildTeamRecordFilter(teamIds);
    leadScope = { ...teamFilter };
    customerScope = { ...teamFilter };
    taskFilter = {
      $or: [
        { assignedTo: { $in: teamIds } },
        { assignedBy: user._id },
        { createdBy: user._id }
      ]
    };
    const [teamLeadIds, teamCustomerIds] = await Promise.all([
      Lead.find(teamFilter).distinct('_id'),
      Customer.find(teamFilter).distinct('_id')
    ]);
    followUpFilter = {
      $or: [
        { assignedSalesExecutive: { $in: teamIds } },
        { assignedSalesExecutive: null, createdBy: { $in: teamIds } },
        ...(teamLeadIds.length > 0 ? [{ leadId: { $in: teamLeadIds } }] : []),
        ...(teamCustomerIds.length > 0 ? [{ customerId: { $in: teamCustomerIds } }] : [])
      ]
    };
  }

  const leadFilter = dateFilter ? { ...leadScope, createdAt: dateFilter } : { ...leadScope };
  const customerFilter = dateFilter ? { ...customerScope, createdAt: dateFilter } : { ...customerScope };

  return { leadFilter, customerFilter, followUpFilter, taskFilter, leadScope, customerScope, dateFilter, teamIds };
};

/**
 * @desc    Get role-based CRM Dashboard summary metrics
 * @route   GET /api/dashboard/summary
 * @access  Private
 */
const getDashboardSummary = async (req, res, next) => {
  try {
    const scopeResult = await buildScopeFilters(req.user, req.query);
    if (scopeResult.error) {
      return sendError(res, 400, scopeResult.error);
    }

    const { leadFilter, customerFilter, followUpFilter, taskFilter, leadScope, teamIds } = scopeResult;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const todayLeadFilter = {
      ...leadScope,
      createdAt: { $gte: startOfToday }
    };
    const monthLeadFilter = {
      ...leadScope,
      createdAt: { $gte: startOfMonth }
    };

    const execPerfMatch =
      req.user.role === 'sales_executive'
        ? null
        : req.user.role === 'manager'
        ? { ...leadFilter, assignedSalesExecutive: { $in: teamIds } }
        : { ...leadFilter, assignedSalesExecutive: { $ne: null } };

    const [
      statusCountsAgg,
      sourceCountsAgg,
      totalLeads,
      totalCustomers,
      leadsToday,
      leadsThisMonth,
      upcomingFollowUpsCount,
      overdueFollowUpsCount,
      pendingFollowUpsCount,
      completedFollowUpsCount,
      pendingTasksCount,
      inProgressTasksCount,
      completedTasksCount,
      execPerfAgg
    ] = await Promise.all([
      Lead.aggregate([
        { $match: leadFilter },
        { $group: { _id: '$leadStatus', count: { $sum: 1 } } }
      ]),
      Lead.aggregate([
        { $match: leadFilter },
        { $group: { _id: '$leadSource', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      Lead.countDocuments(leadFilter),
      Customer.countDocuments(customerFilter),
      Lead.countDocuments(todayLeadFilter),
      Lead.countDocuments(monthLeadFilter),
      FollowUp.countDocuments({
        ...followUpFilter,
        followUpStatus: 'Pending',
        followUpDate: { $gte: now }
      }),
      FollowUp.countDocuments({
        ...followUpFilter,
        followUpStatus: 'Pending',
        followUpDate: { $lt: now }
      }),
      FollowUp.countDocuments({
        ...followUpFilter,
        followUpStatus: 'Pending'
      }),
      FollowUp.countDocuments({
        ...followUpFilter,
        followUpStatus: 'Completed'
      }),
      Task.countDocuments({ ...taskFilter, status: 'Pending' }),
      Task.countDocuments({ ...taskFilter, status: 'In Progress' }),
      Task.countDocuments({ ...taskFilter, status: 'Completed' }),
      execPerfMatch
        ? Lead.aggregate([
            { $match: execPerfMatch },
            {
              $group: {
                _id: '$assignedSalesExecutive',
                totalLeads: { $sum: 1 },
                convertedLeads: {
                  $sum: { $cond: [{ $eq: ['$leadStatus', 'Converted'] }, 1, 0] }
                },
                qualifiedLeads: {
                  $sum: { $cond: [{ $in: ['$leadStatus', ['Qualified', 'Interested']] }, 1, 0] }
                }
              }
            },
            { $sort: { totalLeads: -1 } },
            { $limit: 10 }
          ])
        : Promise.resolve([])
    ]);

    const statusMap = {
      New: 0,
      Contacted: 0,
      Interested: 0,
      Qualified: 0,
      Converted: 0,
      Lost: 0
    };

    statusCountsAgg.forEach((item) => {
      if (item._id && Object.prototype.hasOwnProperty.call(statusMap, item._id)) {
        statusMap[item._id] = item.count;
      }
    });

    const conversionPercentage =
      totalLeads > 0 ? Number(((statusMap.Converted / totalLeads) * 100).toFixed(2)) : 0.0;

    // Resolve executive names for Admin & Manager performance summary (never exposed to Sales Executive)
    let salesExecutivePerformance = [];
    if (req.user.role !== 'sales_executive' && execPerfAgg.length > 0) {
      const execIds = execPerfAgg.map((e) => e._id);
      const execUsers = await User.find({ _id: { $in: execIds } }).select('name email role userCode').lean();
      const execMap = new Map(execUsers.map((u) => [u._id.toString(), u]));

      salesExecutivePerformance = execPerfAgg.map((item) => {
        const userDoc = execMap.get(item._id.toString());
        return {
          executiveId: item._id,
          userCode: userDoc ? userDoc.userCode : '',
          name: userDoc ? userDoc.name : 'Assigned Executive',
          email: userDoc ? userDoc.email : '',
          role: userDoc ? userDoc.role : 'sales_executive',
          totalLeads: item.totalLeads,
          qualifiedLeads: item.qualifiedLeads,
          convertedLeads: item.convertedLeads,
          conversionPercentage:
            item.totalLeads > 0 ? Number(((item.convertedLeads / item.totalLeads) * 100).toFixed(2)) : 0
        };
      });
    }

    const leadSourceDistribution = sourceCountsAgg.map((s) => ({
      source: s._id || 'Other',
      count: s.count,
      percentage: totalLeads > 0 ? Number(((s.count / totalLeads) * 100).toFixed(2)) : 0
    }));

    const scopeLabel =
      req.user.role === 'admin' ? 'global' : req.user.role === 'manager' ? 'team' : 'personal';

    const activeLeads = totalLeads - statusMap.Converted - statusMap.Lost;

    const summary = {
      scope: scopeLabel,
      totalLeads,
      activeLeads,
      newLeads: statusMap.New,
      contactedLeads: statusMap.Contacted,
      interestedLeads: statusMap.Interested,
      qualifiedLeads: statusMap.Qualified,
      convertedLeads: statusMap.Converted,
      lostLeads: statusMap.Lost,
      conversionPercentage,
      totalCustomers,
      leadsCreatedToday: leadsToday,
      leadsCreatedThisMonth: leadsThisMonth,
      pendingFollowUps: pendingFollowUpsCount,
      completedFollowUps: completedFollowUpsCount,
      upcomingFollowUps: upcomingFollowUpsCount,
      overdueFollowUps: overdueFollowUpsCount,
      pendingTasks: pendingTasksCount,
      inProgressTasks: inProgressTasksCount,
      completedTasks: completedTasksCount,
      totalTasks: pendingTasksCount + inProgressTasksCount + completedTasksCount,
      leadSourceDistribution,
      salesExecutivePerformance
    };

    if (req.user.role === 'admin') {
      const [totalUsers, activeUsers, inactiveUsers, totalManagers, totalSalesExecutives] =
        await Promise.all([
          User.countDocuments({}),
          User.countDocuments({ isActive: true }),
          User.countDocuments({ isActive: false }),
          User.countDocuments({ role: 'manager' }),
          User.countDocuments({ role: 'sales_executive' })
        ]);
      summary.userSummary = {
        totalUsers,
        activeUsers,
        inactiveUsers,
        totalManagers,
        totalSalesExecutives
      };
    } else if (req.user.role === 'manager') {
      summary.teamSize = Math.max(0, (teamIds || []).length - 1);
    }

    return sendSuccess(res, 200, 'Dashboard summary metrics retrieved successfully', summary);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get leads grouped by status (aggregation pipeline, role-scoped)
 * @route   GET /api/dashboard/leads-by-status
 * @access  Private
 */
const getLeadsByStatus = async (req, res, next) => {
  try {
    const scopeResult = await buildScopeFilters(req.user, req.query);
    if (scopeResult.error) {
      return sendError(res, 400, scopeResult.error);
    }

    const { leadFilter } = scopeResult;

    const [totalLeads, aggregation] = await Promise.all([
      Lead.countDocuments(leadFilter),
      Lead.aggregate([
        { $match: leadFilter },
        {
          $group: {
            _id: '$leadStatus',
            count: { $sum: 1 }
          }
        },
        { $sort: { count: -1 } }
      ])
    ]);

    const statusCounts = {};
    LEAD_STATUS.forEach((status) => {
      statusCounts[status] = 0;
    });

    aggregation.forEach((item) => {
      if (item._id) {
        statusCounts[item._id] = item.count;
      }
    });

    const formattedList = LEAD_STATUS.map((status) => {
      const count = statusCounts[status] || 0;
      const percentage = totalLeads > 0 ? Number(((count / totalLeads) * 100).toFixed(2)) : 0;
      return {
        status,
        count,
        percentage
      };
    });

    return sendSuccess(res, 200, 'Leads grouped by status retrieved successfully', {
      totalLeads,
      breakdown: formattedList
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get recent leads (latest created, role-scoped)
 * @route   GET /api/dashboard/recent-leads
 * @access  Private
 */
const getRecentLeads = async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    let filter = {};
    if (req.user.role === 'sales_executive') {
      filter = { assignedSalesExecutive: req.user._id };
    } else if (req.user.role === 'manager') {
      const teamIds = await getAuthorizedTeamIds(req.user);
      filter = buildTeamRecordFilter(teamIds);
    }

    const recentLeads = await Lead.find(filter)
      .populate('assignedSalesExecutive', 'name email role userCode designation isActive')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return sendSuccess(res, 200, 'Recent leads retrieved successfully', recentLeads);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get upcoming and overdue follow-ups (role-scoped)
 * @route   GET /api/dashboard/follow-ups
 * @access  Private
 */
const getDashboardFollowUps = async (req, res, next) => {
  try {
    const now = new Date();
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const scopeResult = await buildScopeFilters(req.user, {});
    const baseScope = scopeResult.followUpFilter || {};

    const [upcoming, overdue] = await Promise.all([
      FollowUp.find({
        ...baseScope,
        followUpStatus: 'Pending',
        followUpDate: { $gte: now }
      })
        .populate('leadId', 'customerName companyName phoneNumber email leadStatus')
        .populate('customerId', 'customerName companyName phoneNumber email customerStatus')
        .sort({ followUpDate: 1 })
        .limit(limit)
        .lean(),

      FollowUp.find({
        ...baseScope,
        followUpStatus: 'Pending',
        followUpDate: { $lt: now }
      })
        .populate('leadId', 'customerName companyName phoneNumber email leadStatus')
        .populate('customerId', 'customerName companyName phoneNumber email customerStatus')
        .sort({ followUpDate: 1 })
        .limit(limit)
        .lean()
    ]);

    return sendSuccess(res, 200, 'Dashboard follow-ups retrieved successfully', {
      upcomingCount: upcoming.length,
      overdueCount: overdue.length,
      upcoming,
      overdue
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get assigned tasks for dashboard (role-scoped strictly via req.user._id / teamIds)
 * @route   GET /api/dashboard/tasks
 * @access  Private
 */
const getDashboardTasks = async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 6));
    const scopeResult = await buildScopeFilters(req.user, {});
    const tasks = await Task.find(scopeResult.taskFilter || {})
      .populate('assignedTo', 'name email userCode role')
      .populate('assignedBy', 'name email userCode role')
      .populate('leadId', 'customerName')
      .populate('customerId', 'customerName')
      .sort({ status: 1, dueDate: 1, createdAt: -1 })
      .limit(limit)
      .lean();

    return sendSuccess(res, 200, 'Dashboard tasks retrieved successfully', tasks);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardSummary,
  getLeadsByStatus,
  getRecentLeads,
  getDashboardFollowUps,
  getDashboardTasks
};
