const mongoose = require('mongoose');
const { Lead, LEAD_STATUS, LEAD_SOURCES, LEAD_PRIORITIES } = require('../models/Lead');
const { Customer } = require('../models/Customer');
const { FollowUp, FOLLOW_UP_STATUS } = require('../models/FollowUp');
const { User } = require('../models/User');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const {
  getAuthorizedTeamIds,
  buildTeamRecordFilter,
  isUserInAuthorizedScope
} = require('../utils/assigneeHelper');

/**
 * Shared filter parser & validator for reports with strict role/team isolation
 */
const parseReportFilters = async (req, dateField = 'createdAt') => {
  const { startDate, endDate, status, source, priority, executive } = req.query;
  const filterParts = [];
  let teamIds = null;

  if (req.user.role === 'sales_executive') {
    if (executive && executive !== req.user._id.toString()) {
      return {
        error: { statusCode: 403, message: 'Forbidden: Sales executives can only view their own reports' }
      };
    }
    filterParts.push({ assignedSalesExecutive: req.user._id });
  } else if (req.user.role === 'manager') {
    teamIds = await getAuthorizedTeamIds(req.user);
    filterParts.push(buildTeamRecordFilter(teamIds));

    if (executive && executive.trim() !== '') {
      if (!mongoose.Types.ObjectId.isValid(executive.trim())) {
        return { error: { statusCode: 400, message: 'Invalid executive ID format' } };
      }
      const allowed = await isUserInAuthorizedScope(req.user, executive.trim(), teamIds);
      if (!allowed) {
        return {
          error: { statusCode: 403, message: 'Forbidden: Requested executive is outside your authorized team' }
        };
      }
      filterParts.push({ assignedSalesExecutive: new mongoose.Types.ObjectId(executive.trim()) });
    }
  } else if (executive && executive.trim() !== '') {
    if (!mongoose.Types.ObjectId.isValid(executive.trim())) {
      return { error: { statusCode: 400, message: 'Invalid executive ID format' } };
    }
    filterParts.push({ assignedSalesExecutive: new mongoose.Types.ObjectId(executive.trim()) });
  }

  if (startDate || endDate) {
    const dateCond = {};
    if (startDate) {
      const start = new Date(startDate);
      if (Number.isNaN(start.getTime())) {
        return { error: { statusCode: 400, message: 'Invalid startDate format' } };
      }
      start.setUTCHours(0, 0, 0, 0);
      dateCond.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      if (Number.isNaN(end.getTime())) {
        return { error: { statusCode: 400, message: 'Invalid endDate format' } };
      }
      end.setUTCHours(23, 59, 59, 999);
      dateCond.$lte = end;
    }
    filterParts.push({ [dateField]: dateCond });
  }

  const filter = filterParts.length === 0 ? {} : filterParts.length === 1 ? filterParts[0] : { $and: filterParts };
  return { filter, filterParts, teamIds, executive, status, source, priority };
};

/**
 * @desc    Detailed Leads Report
 * @route   GET /api/reports/leads
 * @access  Private
 */
const getLeadsReport = async (req, res, next) => {
  try {
    const parsed = await parseReportFilters(req, 'createdAt');
    if (parsed.error) return sendError(res, parsed.error.statusCode, parsed.error.message);

    const { filterParts, status, source, priority } = parsed;
    const extraParts = [...filterParts];

    if (status && status.trim() !== '') {
      if (!LEAD_STATUS.includes(status.trim())) {
        return sendError(res, 400, `Invalid status filter. Allowed: ${LEAD_STATUS.join(', ')}`);
      }
      extraParts.push({ leadStatus: status.trim() });
    }
    if (source && source.trim() !== '') {
      if (!LEAD_SOURCES.includes(source.trim())) {
        return sendError(res, 400, `Invalid source filter. Allowed: ${LEAD_SOURCES.join(', ')}`);
      }
      extraParts.push({ leadSource: source.trim() });
    }
    if (priority && priority.trim() !== '') {
      if (!LEAD_PRIORITIES.includes(priority.trim())) {
        return sendError(res, 400, `Invalid priority filter. Allowed: ${LEAD_PRIORITIES.join(', ')}`);
      }
      extraParts.push({ priority: priority.trim() });
    }

    const filter = extraParts.length === 0 ? {} : extraParts.length === 1 ? extraParts[0] : { $and: extraParts };

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [leads, totalRecords] = await Promise.all([
      Lead.find(filter)
        .populate('assignedSalesExecutive', 'name email role userCode')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Lead.countDocuments(filter)
    ]);

    return sendSuccess(res, 200, 'Leads report generated successfully', leads, {
      totalRecords,
      currentPage: page,
      totalPages: Math.ceil(totalRecords / limit) || 1,
      limit
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Lead Status Distribution Report
 * @route   GET /api/reports/lead-status
 * @access  Private
 */
const getLeadStatusReport = async (req, res, next) => {
  try {
    const parsed = await parseReportFilters(req, 'createdAt');
    if (parsed.error) return sendError(res, parsed.error.statusCode, parsed.error.message);

    const { filter } = parsed;

    const [totalLeads, agg] = await Promise.all([
      Lead.countDocuments(filter),
      Lead.aggregate([
        { $match: filter },
        { $group: { _id: '$leadStatus', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ])
    ]);

    const counts = new Map(agg.map((item) => [item._id, item.count]));
    const report = LEAD_STATUS.map((st) => {
      const count = counts.get(st) || 0;
      return {
        status: st,
        count,
        percentage: totalLeads > 0 ? Number(((count / totalLeads) * 100).toFixed(2)) : 0
      };
    });

    return sendSuccess(res, 200, 'Lead status report generated successfully', {
      totalLeads,
      report
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Lead Source Performance Report
 * @route   GET /api/reports/lead-source
 * @access  Private
 */
const getLeadSourceReport = async (req, res, next) => {
  try {
    const parsed = await parseReportFilters(req, 'createdAt');
    if (parsed.error) return sendError(res, parsed.error.statusCode, parsed.error.message);

    const { filter } = parsed;

    const agg = await Lead.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$leadSource',
          totalLeads: { $sum: 1 },
          convertedLeads: {
            $sum: { $cond: [{ $eq: ['$leadStatus', 'Converted'] }, 1, 0] }
          },
          lostLeads: {
            $sum: { $cond: [{ $eq: ['$leadStatus', 'Lost'] }, 1, 0] }
          }
        }
      },
      { $sort: { totalLeads: -1 } }
    ]);

    const totalLeads = agg.reduce((acc, s) => acc + s.totalLeads, 0);
    const report = agg.map((item) => ({
      source: item._id || 'Other',
      totalLeads: item.totalLeads,
      convertedLeads: item.convertedLeads,
      lostLeads: item.lostLeads,
      conversionRate:
        item.totalLeads > 0 ? Number(((item.convertedLeads / item.totalLeads) * 100).toFixed(2)) : 0,
      sharePercentage:
        totalLeads > 0 ? Number(((item.totalLeads / totalLeads) * 100).toFixed(2)) : 0
    }));

    return sendSuccess(res, 200, 'Lead source report generated successfully', {
      totalLeads,
      report
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Sales Executive Performance Report
 * @route   GET /api/reports/sales-performance
 * @access  Private
 */
const getSalesPerformanceReport = async (req, res, next) => {
  try {
    const parsed = await parseReportFilters(req, 'createdAt');
    if (parsed.error) return sendError(res, parsed.error.statusCode, parsed.error.message);

    const { filter, teamIds, executive } = parsed;
    const now = new Date();

    // Target team members strictly scoped by role
    let userFilter;
    if (req.user.role === 'sales_executive') {
      userFilter = { _id: req.user._id };
    } else if (req.user.role === 'manager') {
      userFilter = executive
        ? { _id: new mongoose.Types.ObjectId(executive.trim()) }
        : { _id: { $in: teamIds } };
    } else {
      userFilter = executive
        ? { _id: new mongoose.Types.ObjectId(executive.trim()) }
        : { role: { $in: ['manager', 'sales_executive'] } };
    }

    const teamUsers = await User.find(userFilter).select('name email role userCode managerId isActive').lean();
    const followUpMatch =
      req.user.role === 'sales_executive'
        ? { assignedSalesExecutive: req.user._id }
        : req.user.role === 'manager'
          ? executive
            ? { assignedSalesExecutive: new mongoose.Types.ObjectId(executive.trim()) }
            : { assignedSalesExecutive: { $in: teamIds } }
          : executive
            ? { assignedSalesExecutive: new mongoose.Types.ObjectId(executive.trim()) }
            : {};

    const [leadStats, customerStats, followUpStats] = await Promise.all([
      Lead.aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$assignedSalesExecutive',
            totalLeads: { $sum: 1 },
            convertedLeads: { $sum: { $cond: [{ $eq: ['$leadStatus', 'Converted'] }, 1, 0] } },
            activeLeads: {
              $sum: {
                $cond: [{ $not: [{ $in: ['$leadStatus', ['Converted', 'Lost']] }] }, 1, 0]
              }
            }
          }
        }
      ]),
      Customer.aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$assignedSalesExecutive',
            totalCustomers: { $sum: 1 }
          }
        }
      ]),
      FollowUp.aggregate([
        { $match: followUpMatch },
        {
          $group: {
            _id: '$assignedSalesExecutive',
            completedFollowUps: {
              $sum: { $cond: [{ $eq: ['$followUpStatus', 'Completed'] }, 1, 0] }
            },
            pendingFollowUps: {
              $sum: { $cond: [{ $eq: ['$followUpStatus', 'Pending'] }, 1, 0] }
            },
            overdueFollowUps: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$followUpStatus', 'Pending'] },
                      { $lt: ['$followUpDate', now] }
                    ]
                  },
                  1,
                  0
                ]
              }
            }
          }
        }
      ])
    ]);

    const leadMap = new Map(leadStats.filter((x) => x._id).map((x) => [x._id.toString(), x]));
    const custMap = new Map(customerStats.filter((x) => x._id).map((x) => [x._id.toString(), x]));
    const fuMap = new Map(followUpStats.filter((x) => x._id).map((x) => [x._id.toString(), x]));

    const report = teamUsers.map((u) => {
      const uid = u._id.toString();
      const l = leadMap.get(uid) || { totalLeads: 0, convertedLeads: 0, activeLeads: 0 };
      const c = custMap.get(uid) || { totalCustomers: 0 };
      const f = fuMap.get(uid) || { completedFollowUps: 0, pendingFollowUps: 0, overdueFollowUps: 0 };

      return {
        executiveId: u._id,
        userCode: u.userCode,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        totalLeads: l.totalLeads,
        activeLeads: l.activeLeads,
        convertedLeads: l.convertedLeads,
        conversionRate: l.totalLeads > 0 ? Number(((l.convertedLeads / l.totalLeads) * 100).toFixed(2)) : 0,
        totalCustomers: c.totalCustomers,
        completedFollowUps: f.completedFollowUps,
        pendingFollowUps: f.pendingFollowUps,
        overdueFollowUps: f.overdueFollowUps
      };
    });

    return sendSuccess(res, 200, 'Sales executive performance report generated successfully', report);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Customer Conversion Report
 * @route   GET /api/reports/conversions
 * @access  Private
 */
const getConversionReport = async (req, res, next) => {
  try {
    const parsed = await parseReportFilters(req, 'createdAt');
    if (parsed.error) return sendError(res, parsed.error.statusCode, parsed.error.message);

    const { filter, filterParts } = parsed;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const conversionParts = [...filterParts, { sourceLead: { $ne: null } }];
    const conversionFilter =
      conversionParts.length === 1 ? conversionParts[0] : { $and: conversionParts };
    const convertedLeadParts = [...filterParts, { leadStatus: 'Converted' }];
    const convertedLeadFilter =
      convertedLeadParts.length === 1 ? convertedLeadParts[0] : { $and: convertedLeadParts };

    const [totalLeads, convertedLeadsCount, convertedCustomers, totalConvertedCustomers] = await Promise.all([
      Lead.countDocuments(filter),
      Lead.countDocuments(convertedLeadFilter),
      Customer.find(conversionFilter)
        .populate('sourceLead', 'customerName leadSource createdAt')
        .populate('assignedSalesExecutive', 'name email role userCode')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Customer.countDocuments(conversionFilter)
    ]);

    const conversionRate =
      totalLeads > 0 ? Number(((convertedLeadsCount / totalLeads) * 100).toFixed(2)) : 0;

    return sendSuccess(
      res,
      200,
      'Customer conversion report generated successfully',
      {
        summary: {
          totalLeads,
          convertedLeads: convertedLeadsCount,
          convertedCustomersCount: totalConvertedCustomers,
          conversionRate
        },
        conversions: convertedCustomers
      },
      {
        totalRecords: totalConvertedCustomers,
        currentPage: page,
        totalPages: Math.ceil(totalConvertedCustomers / limit) || 1,
        limit
      }
    );
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Follow-ups Report (with status, overdue & date filtering)
 * @route   GET /api/reports/follow-ups
 * @access  Private
 */
const getFollowUpsReport = async (req, res, next) => {
  try {
    const parsed = await parseReportFilters(req, 'followUpDate');
    if (parsed.error) return sendError(res, parsed.error.statusCode, parsed.error.message);

    const { filterParts, status } = parsed;
    const now = new Date();
    const fuParts = [...filterParts];

    if (status && status.trim() !== '') {
      if (!FOLLOW_UP_STATUS.includes(status.trim())) {
        return sendError(res, 400, `Invalid follow-up status. Allowed: ${FOLLOW_UP_STATUS.join(', ')}`);
      }
      fuParts.push({ followUpStatus: status.trim() });
    }

    if (req.query.overdue === 'true') {
      fuParts.push({ followUpStatus: 'Pending', followUpDate: { $lt: now } });
    }

    const filter = fuParts.length === 0 ? {} : fuParts.length === 1 ? fuParts[0] : { $and: fuParts };

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [followUps, totalRecords, statusSummary] = await Promise.all([
      FollowUp.find(filter)
        .populate('leadId', 'customerName companyName phoneNumber leadStatus')
        .populate('customerId', 'customerName companyName phoneNumber customerStatus')
        .populate('assignedSalesExecutive', 'name email role userCode')
        .sort({ followUpDate: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      FollowUp.countDocuments(filter),
      FollowUp.aggregate([
        { $match: filter },
        { $group: { _id: '$followUpStatus', count: { $sum: 1 } } }
      ])
    ]);

    const enriched = followUps.map((f) => ({
      ...f,
      isOverdue: f.followUpStatus === 'Pending' && new Date(f.followUpDate) < now
    }));

    return sendSuccess(
      res,
      200,
      'Follow-ups report generated successfully',
      {
        statusBreakdown: statusSummary.map((s) => ({ status: s._id, count: s.count })),
        followUps: enriched
      },
      {
        totalRecords,
        currentPage: page,
        totalPages: Math.ceil(totalRecords / limit) || 1,
        limit
      }
    );
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Overdue Follow-ups Report
 * @route   GET /api/reports/overdue-followups
 * @access  Private
 */
const getOverdueFollowUpsReport = async (req, res, next) => {
  req.query.overdue = 'true';
  return getFollowUpsReport(req, res, next);
};

module.exports = {
  getLeadsReport,
  getLeadStatusReport,
  getLeadSourceReport,
  getSalesPerformanceReport,
  getConversionReport,
  getFollowUpsReport,
  getOverdueFollowUpsReport
};
