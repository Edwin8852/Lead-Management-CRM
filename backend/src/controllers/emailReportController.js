const crypto = require('crypto');
const mongoose = require('mongoose');
const { User } = require('../models/User');
const { EmailConfig, encryptSecret } = require('../models/EmailConfig');
const { EmailHistory, EMAIL_REPORT_TYPES, DELIVERY_STATUSES } = require('../models/EmailHistory');
const {
  ScheduledReport,
  SCHEDULE_REPORT_TYPES,
  SCHEDULE_FREQUENCIES,
  SCHEDULE_FILE_FORMATS
} = require('../models/ScheduledReport');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { recordActivity } = require('../utils/activityLogger');
const {
  EMAIL_REGEX,
  normalizeSmtpPass,
  getSafeEmailSettings,
  sendTestEmail,
  sendReportEmail
} = require('../services/emailService');
const {
  VALID_REPORT_TYPES,
  generateAttachmentForRecipient
} = require('../services/reportGeneratorService');
const { executeSchedule } = require('../services/reportSchedulerService');

/**
 * @desc    Admin: Generate & email RBAC-scoped CRM reports to selected CRM users / authorized emails
 * @route   POST /api/email-reports/send
 * @access  Private (Admin Only)
 */
const sendReportNow = async (req, res, next) => {
  try {
    const {
      reportType,
      fileFormat = 'PDF',
      startDate = '',
      endDate = '',
      recipientIds = [],
      additionalEmails = [],
      customSubject = '',
      customMessage = ''
    } = req.body;

    if (!VALID_REPORT_TYPES.includes(reportType)) {
      return sendError(res, 400, `Invalid report type. Allowed: ${VALID_REPORT_TYPES.join(', ')}`);
    }

    if (!SCHEDULE_FILE_FORMATS.includes(fileFormat)) {
      return sendError(res, 400, 'File format must be PDF or Excel');
    }

    const idsList = Array.isArray(recipientIds) ? recipientIds.filter(Boolean) : [];
    const extraEmails = Array.isArray(additionalEmails)
      ? additionalEmails.map((e) => String(e || '').trim().toLowerCase()).filter(Boolean)
      : [];

    if (idsList.length === 0 && extraEmails.length === 0) {
      return sendError(res, 400, 'Please select at least one CRM recipient or valid email address');
    }

    for (const em of extraEmails) {
      if (!EMAIL_REGEX.test(em)) {
        return sendError(res, 400, `Invalid email address: ${em}`);
      }
    }

    const deliveryTasks = [];
    const queuedEmails = new Set();

    // 1. Resolve selected CRM users cleanly from DB
    if (idsList.length > 0) {
      const validIds = idsList.filter((id) => mongoose.Types.ObjectId.isValid(id));
      if (validIds.length !== idsList.length) {
        return sendError(res, 400, 'One or more recipient user IDs are invalid');
      }

      const users = await User.find({ _id: { $in: validIds } }).select('-password').lean();
      if (users.length !== validIds.length) {
        return sendError(res, 404, 'One or more selected recipients were not found');
      }

      for (const u of users) {
        if (!u.isActive) {
          return sendError(res, 400, `Cannot send report to inactive account '${u.name}' (${u.email})`);
        }
        queuedEmails.add(u.email.toLowerCase());
        deliveryTasks.push({ recipientUser: u, recipientEmail: u.email });
      }
    }

    // 2. Handle additional email addresses safely without RBAC bypass
    for (const emailAddr of extraEmails) {
      if (queuedEmails.has(emailAddr)) continue;
      const matchedUser = await User.findOne({ email: emailAddr }).select('-password').lean();
      if (matchedUser) {
        if (!matchedUser.isActive) {
          return sendError(res, 400, `Cannot send report to inactive user email '${emailAddr}'`);
        }
        // Automatically enforce that user's strict RBAC scope (Manager -> Team, Rep -> Personal)
        deliveryTasks.push({ recipientUser: matchedUser, recipientEmail: matchedUser.email });
      } else {
        // Authorized external stakeholder triggered strictly by Admin
        deliveryTasks.push({ recipientUser: null, recipientEmail: emailAddr });
      }
      queuedEmails.add(emailAddr);
    }

    const requestId = req.headers['x-request-id'] || crypto.randomUUID();
    const recipientCount = deliveryTasks.length;
    const results = [];
    for (const task of deliveryTasks) {
      const outcome = await sendReportEmail({
        recipientUser: task.recipientUser,
        recipientEmail: task.recipientEmail,
        reportType,
        fileFormat,
        startDate,
        endDate,
        customSubject,
        customMessage,
        sentBy: req.user._id,
        isScheduled: false,
        requestId,
        recipientCount
      });
      results.push({
        recipientEmail: task.recipientEmail,
        recipientName: task.recipientUser ? task.recipientUser.name : 'Authorized Recipient',
        recipientRole: task.recipientUser ? task.recipientUser.role : 'external',
        scopeSummary: outcome.scopeSummary,
        deliveryStatus: outcome.deliveryStatus,
        error: outcome.error || null,
        message: outcome.error || null,
        statusCode: outcome.statusCode || 200
      });
    }

    const sentCount = results.filter((r) => r.deliveryStatus === 'Sent').length;
    const failedCount = results.length - sentCount;

    await recordActivity({
      activityType: 'REPORT_EMAILED',
      description: `Admin dispatched '${reportType}' (${fileFormat}) to ${results.length} recipient(s) (${sentCount} sent, ${failedCount} failed)`,
      performedBy: req.user._id,
      metadata: { reportType, fileFormat, sentCount, failedCount }
    });

    if (sentCount === 0 && failedCount > 0) {
      const failureStatus = results[0]?.statusCode || 502;
      return sendError(
        res,
        failureStatus,
        `Report email delivery failed: ${results[0]?.error || 'Check SMTP configuration'}`,
        results
      );
    }

    return sendSuccess(res, 200, `Report processed (${sentCount} sent, ${failedCount} failed)`, {
      totalAttempted: results.length,
      sentCount,
      failedCount,
      results
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Admin: Download RBAC-scoped PDF or Excel report directly
 * @route   POST /api/email-reports/download
 * @access  Private (Admin Only)
 */
const downloadReportFile = async (req, res, next) => {
  try {
    const { reportType, fileFormat = 'PDF', startDate = '', endDate = '', targetUserId = '' } = req.body;
    if (!VALID_REPORT_TYPES.includes(reportType)) {
      return sendError(res, 400, `Invalid report type. Allowed: ${VALID_REPORT_TYPES.join(', ')}`);
    }
    if (!SCHEDULE_FILE_FORMATS.includes(fileFormat)) {
      return sendError(res, 400, 'File format must be PDF or Excel');
    }

    let recipientUser = req.user;
    if (targetUserId) {
      if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
        return sendError(res, 400, 'Invalid targetUserId');
      }
      const target = await User.findById(targetUserId).select('-password').lean();
      if (!target) {
        return sendError(res, 404, 'Target user not found');
      }
      recipientUser = target;
    }

    const file = await generateAttachmentForRecipient({
      recipientUser,
      reportType,
      fileFormat,
      startDate,
      endDate
    });

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    return res.send(file.buffer);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Admin: Get paginated Email History with filters
 * @route   GET /api/email-reports/history
 * @access  Private (Admin Only)
 */
const getEmailHistory = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 15));
    const skip = (page - 1) * limit;

    const { reportType, deliveryStatus, recipient, startDate, endDate } = req.query;
    const filter = {};

    if (reportType && reportType.trim() !== '') {
      if (!EMAIL_REPORT_TYPES.includes(reportType.trim())) {
        return sendError(res, 400, 'Invalid reportType filter');
      }
      filter.reportType = reportType.trim();
    }

    if (deliveryStatus && deliveryStatus.trim() !== '') {
      if (!DELIVERY_STATUSES.includes(deliveryStatus.trim())) {
        return sendError(res, 400, 'Invalid deliveryStatus filter');
      }
      filter.deliveryStatus = deliveryStatus.trim();
    }

    if (recipient && recipient.trim() !== '') {
      const regex = new RegExp(recipient.trim(), 'i');
      filter.$or = [{ recipientName: regex }, { recipientEmail: regex }];
    }

    if (startDate || endDate) {
      filter.sentDate = {};
      if (startDate) {
        const start = new Date(startDate);
        if (!Number.isNaN(start.getTime())) {
          start.setUTCHours(0, 0, 0, 0);
          filter.sentDate.$gte = start;
        }
      }
      if (endDate) {
        const end = new Date(endDate);
        if (!Number.isNaN(end.getTime())) {
          end.setUTCHours(23, 59, 59, 999);
          filter.sentDate.$lte = end;
        }
      }
    }

    const [records, totalCount] = await Promise.all([
      EmailHistory.find(filter)
        .populate('recipientUser', 'name userCode email role')
        .populate('sentBy', 'name userCode email role')
        .sort({ sentDate: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      EmailHistory.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalCount / limit) || 1;
    return sendSuccess(res, 200, 'Email history retrieved successfully', records, {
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
 * @desc    Admin: Scheduled Reports CRUD + Run Now
 * @route   GET/POST/PUT/PATCH/DELETE /api/email-reports/schedules
 * @access  Private (Admin Only)
 */
const getSchedules = async (req, res, next) => {
  try {
    const schedules = await ScheduledReport.find({})
      .populate('recipientUser', 'name userCode email role isActive')
      .populate('createdBy', 'name userCode email')
      .sort({ createdAt: -1 })
      .lean();

    return sendSuccess(res, 200, 'Scheduled reports retrieved successfully', schedules);
  } catch (error) {
    next(error);
  }
};

const createSchedule = async (req, res, next) => {
  try {
    const {
      name = '',
      reportType,
      fileFormat = 'PDF',
      recipientUserId,
      frequency,
      deliveryTime,
      dayOfWeek = 1,
      dayOfMonth = 1,
      enabled = true
    } = req.body;

    if (!SCHEDULE_REPORT_TYPES.includes(reportType)) {
      return sendError(res, 400, 'Invalid scheduled report type');
    }
    if (!SCHEDULE_FREQUENCIES.includes(frequency)) {
      return sendError(res, 400, 'Frequency must be Daily, Weekly, or Monthly');
    }
    if (!SCHEDULE_FILE_FORMATS.includes(fileFormat)) {
      return sendError(res, 400, 'File format must be PDF or Excel');
    }
    if (!recipientUserId || !mongoose.Types.ObjectId.isValid(recipientUserId)) {
      return sendError(res, 400, 'Valid CRM recipientUserId is required');
    }

    const user = await User.findById(recipientUserId).select('name email role userCode isActive').lean();
    if (!user || !user.isActive) {
      return sendError(res, 400, 'Selected CRM recipient does not exist or is inactive');
    }

    const schedule = await ScheduledReport.create({
      name: name ? name.trim() : `${reportType} (${frequency})`,
      reportType,
      fileFormat,
      recipientUser: user._id,
      recipientEmail: user.email,
      frequency,
      deliveryTime,
      dayOfWeek: Number(dayOfWeek),
      dayOfMonth: Number(dayOfMonth),
      enabled: Boolean(enabled),
      createdBy: req.user._id
    });

    await recordActivity({
      activityType: 'SCHEDULED_REPORT_CREATED',
      description: `Admin created ${frequency} schedule for '${reportType}' -> ${user.name} (${user.userCode})`,
      performedBy: req.user._id,
      metadata: { scheduleId: schedule._id, reportType, frequency, recipientUserId: user._id }
    });

    const populated = await ScheduledReport.findById(schedule._id)
      .populate('recipientUser', 'name userCode email role isActive')
      .lean();

    return sendSuccess(res, 201, 'Scheduled report created successfully', populated);
  } catch (error) {
    next(error);
  }
};

const updateSchedule = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 400, 'Invalid schedule ID');
    }

    const schedule = await ScheduledReport.findById(id);
    if (!schedule) {
      return sendError(res, 404, 'Scheduled report not found');
    }

    const { name, reportType, fileFormat, recipientUserId, frequency, deliveryTime, dayOfWeek, dayOfMonth, enabled } =
      req.body;

    if (reportType !== undefined) {
      if (!SCHEDULE_REPORT_TYPES.includes(reportType)) return sendError(res, 400, 'Invalid reportType');
      schedule.reportType = reportType;
    }
    if (fileFormat !== undefined) {
      if (!SCHEDULE_FILE_FORMATS.includes(fileFormat)) return sendError(res, 400, 'Invalid fileFormat');
      schedule.fileFormat = fileFormat;
    }
    if (frequency !== undefined) {
      if (!SCHEDULE_FREQUENCIES.includes(frequency)) return sendError(res, 400, 'Invalid frequency');
      schedule.frequency = frequency;
    }
    if (deliveryTime !== undefined) schedule.deliveryTime = deliveryTime;
    if (dayOfWeek !== undefined) schedule.dayOfWeek = Number(dayOfWeek);
    if (dayOfMonth !== undefined) schedule.dayOfMonth = Number(dayOfMonth);
    if (name !== undefined) schedule.name = name.trim();
    if (enabled !== undefined) schedule.enabled = Boolean(enabled);

    if (recipientUserId !== undefined) {
      if (!mongoose.Types.ObjectId.isValid(recipientUserId)) {
        return sendError(res, 400, 'Invalid recipientUserId');
      }
      const user = await User.findById(recipientUserId).select('email isActive').lean();
      if (!user || !user.isActive) {
        return sendError(res, 400, 'Selected CRM recipient does not exist or is inactive');
      }
      schedule.recipientUser = user._id;
      schedule.recipientEmail = user.email;
    }

    await schedule.save();

    await recordActivity({
      activityType: 'SCHEDULED_REPORT_UPDATED',
      description: `Admin updated scheduled report '${schedule.name}'`,
      performedBy: req.user._id,
      metadata: { scheduleId: schedule._id, enabled: schedule.enabled }
    });

    const populated = await ScheduledReport.findById(schedule._id)
      .populate('recipientUser', 'name userCode email role isActive')
      .lean();

    return sendSuccess(res, 200, 'Scheduled report updated successfully', populated);
  } catch (error) {
    next(error);
  }
};

const toggleSchedule = async (req, res, next) => {
  try {
    const { id } = req.params;
    const schedule = await ScheduledReport.findById(id);
    if (!schedule) {
      return sendError(res, 404, 'Scheduled report not found');
    }
    schedule.enabled = !schedule.enabled;
    await schedule.save();

    const populated = await ScheduledReport.findById(schedule._id)
      .populate('recipientUser', 'name userCode email role isActive')
      .lean();
    return sendSuccess(
      res,
      200,
      `Scheduled report ${schedule.enabled ? 'enabled' : 'disabled'}`,
      populated
    );
  } catch (error) {
    next(error);
  }
};

const deleteSchedule = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await ScheduledReport.findByIdAndDelete(id);
    if (!deleted) {
      return sendError(res, 404, 'Scheduled report not found');
    }
    return sendSuccess(res, 200, 'Scheduled report deleted successfully', { deletedId: id });
  } catch (error) {
    next(error);
  }
};

const runScheduleNow = async (req, res, next) => {
  try {
    const { id } = req.params;
    const schedule = await ScheduledReport.findById(id).lean();
    if (!schedule) {
      return sendError(res, 404, 'Scheduled report not found');
    }

    const result = await executeSchedule(schedule, {
      forceRun: true,
      triggeredBy: req.user._id
    });

    if (result.deliveryStatus === 'Failed') {
      return sendError(
        res,
        result.statusCode || 502,
        `Scheduled report delivery failed: ${result.error}`
      );
    }

    return sendSuccess(res, 200, 'Scheduled report executed and sent successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Admin: Get / Update SMTP Email Settings + Send Test Email
 * @route   GET/PUT/POST /api/email-reports/settings
 * @access  Private (Admin Only)
 */
const getEmailSettings = async (req, res, next) => {
  try {
    const settings = await getSafeEmailSettings();
    return sendSuccess(res, 200, 'Email settings retrieved successfully', settings);
  } catch (error) {
    next(error);
  }
};

const updateEmailSettings = async (req, res, next) => {
  try {
    const { smtpHost, smtpPort, smtpUser, smtpPass, senderName, senderEmail } = req.body;

    if (!smtpHost || !String(smtpHost).trim()) {
      return sendError(res, 400, 'SMTP Host is required');
    }
    const portNum = Number(smtpPort);
    if (!portNum || Number.isNaN(portNum) || portNum < 1 || portNum > 65535) {
      return sendError(res, 400, 'Valid SMTP Port (1-65535) is required');
    }
    if (!smtpUser || !String(smtpUser).trim()) {
      return sendError(res, 400, 'SMTP Username is required');
    }
    if (!senderEmail || !EMAIL_REGEX.test(String(senderEmail).trim())) {
      return sendError(res, 400, 'Valid Sender Email address is required');
    }

    const existing = await EmailConfig.findOne({ key: 'default' }).select('+smtpPassEncrypted');
    const updateDoc = {
      smtpHost: String(smtpHost).trim(),
      smtpPort: portNum,
      smtpUser: String(smtpUser).trim(),
      senderName: (senderName || 'Lead Management CRM').trim(),
      senderEmail: String(senderEmail).trim().toLowerCase(),
      updatedBy: req.user._id
    };

    if (smtpPass && String(smtpPass).trim() !== '') {
      const normalizedPass = normalizeSmtpPass(updateDoc.smtpHost, smtpPass);
      updateDoc.smtpPassEncrypted = encryptSecret(normalizedPass);
    } else if (!existing?.smtpPassEncrypted) {
      return sendError(res, 400, 'SMTP Password (Gmail App Password) is required for initial configuration');
    }

    await EmailConfig.findOneAndUpdate(
      { key: 'default' },
      { $set: updateDoc },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await recordActivity({
      activityType: 'EMAIL_SETTINGS_UPDATED',
      description: `Admin updated SMTP email settings (${updateDoc.smtpHost}:${updateDoc.smtpPort})`,
      performedBy: req.user._id,
      metadata: { smtpHost: updateDoc.smtpHost, smtpPort: updateDoc.smtpPort, senderEmail: updateDoc.senderEmail }
    });

    const safeSettings = await getSafeEmailSettings();
    return sendSuccess(res, 200, 'SMTP settings saved securely', safeSettings);
  } catch (error) {
    next(error);
  }
};

const sendSmtpTestEmail = async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const toEmail = String(body.toEmail || body.recipientEmail || body.email || req.user?.email || '').trim();
    if (!toEmail || !EMAIL_REGEX.test(toEmail)) {
      return sendError(res, 400, 'Please provide a valid recipient email address for testing', [
        { field: 'toEmail', message: 'Valid recipient email address is required' }
      ]);
    }

    const overrideKeys = ['smtpHost', 'smtpPort', 'smtpUser', 'smtpPass', 'senderName', 'senderEmail'];
    const hasOverride = overrideKeys.some((k) => body[k] !== undefined && String(body[k]).trim() !== '');
    const smtpOverride = hasOverride
      ? {
          smtpHost: body.smtpHost,
          smtpPort: body.smtpPort,
          smtpUser: body.smtpUser,
          smtpPass: body.smtpPass,
          senderName: body.senderName,
          senderEmail: body.senderEmail
        }
      : null;

    const requestId = req.headers['x-request-id'] || crypto.randomUUID();
    const outcome = await sendTestEmail({ toEmail, sentBy: req.user._id, smtpOverride, requestId });
    return sendSuccess(res, 200, `Test email sent successfully to ${toEmail}`, outcome);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendReportNow,
  downloadReportFile,
  getEmailHistory,
  getSchedules,
  createSchedule,
  updateSchedule,
  toggleSchedule,
  deleteSchedule,
  runScheduleNow,
  getEmailSettings,
  updateEmailSettings,
  sendSmtpTestEmail
};
