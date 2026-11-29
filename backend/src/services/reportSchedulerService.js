const cron = require('node-cron');
const { ScheduledReport } = require('../models/ScheduledReport');
const { User } = require('../models/User');
const { sendReportEmail } = require('./emailService');

let cronTask = null;

/**
 * Computes a deterministic period key for deduplicating scheduled runs:
 * - Daily:   YYYY-MM-DD
 * - Weekly:  YYYY-WNN
 * - Monthly: YYYY-MM
 */
const getPeriodKey = (frequency, date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  if (frequency === 'Daily') {
    return `${year}-${month}-${day}`;
  }

  if (frequency === 'Weekly') {
    const startOfYear = new Date(year, 0, 1);
    const pastDays = Math.floor((date - startOfYear) / 86400000);
    const weekNum = Math.ceil((pastDays + startOfYear.getDay() + 1) / 7);
    return `${year}-W${String(weekNum).padStart(2, '0')}`;
  }

  return `${year}-${month}`;
};

const isScheduleDueNow = (schedule, now = new Date()) => {
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (currentHHMM < schedule.deliveryTime) return false;

  if (schedule.frequency === 'Weekly' && now.getDay() !== Number(schedule.dayOfWeek ?? 1)) {
    return false;
  }
  if (schedule.frequency === 'Monthly' && now.getDate() !== Number(schedule.dayOfMonth ?? 1)) {
    return false;
  }
  return true;
};

const executeSchedule = async (schedule, { forceRun = false, triggeredBy = null } = {}) => {
  const now = new Date();
  const periodKey = forceRun
    ? `${getPeriodKey(schedule.frequency, now)}-manual-${Date.now()}`
    : getPeriodKey(schedule.frequency, now);

  let claimed = schedule;
  const previousDateKey = schedule.lastSentDateKey || '';

  if (!forceRun) {
    claimed = await ScheduledReport.findOneAndUpdate(
      {
        _id: schedule._id,
        enabled: true,
        lastSentDateKey: { $ne: periodKey }
      },
      {
        $set: {
          lastSentDateKey: periodKey,
          lastRunAt: now
        }
      },
      { new: true }
    );
    if (!claimed) {
      return { skipped: true, reason: 'Already executed for current schedule period' };
    }
  } else {
    claimed = await ScheduledReport.findByIdAndUpdate(
      schedule._id,
      { $set: { lastRunAt: now } },
      { new: true }
    );
  }

  const recipientUser = await User.findById(claimed.recipientUser).select('-password').lean();
  if (!recipientUser || !recipientUser.isActive) {
    await ScheduledReport.findByIdAndUpdate(claimed._id, {
      $set: {
        lastStatus: 'Failed',
        ...(!forceRun ? { lastSentDateKey: previousDateKey } : {})
      }
    });
    return {
      skipped: false,
      deliveryStatus: 'Failed',
      error: 'Target CRM recipient does not exist or is inactive'
    };
  }

  const result = await sendReportEmail({
    recipientUser,
    recipientEmail: claimed.recipientEmail || recipientUser.email,
    reportType: claimed.reportType,
    fileFormat: claimed.fileFormat,
    sentBy: triggeredBy || claimed.createdBy || null,
    isScheduled: true,
    scheduleId: claimed._id
  });

  // Only preserve period lock when delivery actually succeeded; failed runs do NOT falsely mark period complete
  await ScheduledReport.findByIdAndUpdate(claimed._id, {
    $set: {
      lastStatus: result.deliveryStatus,
      ...(result.deliveryStatus === 'Failed' && !forceRun
        ? { lastSentDateKey: previousDateKey }
        : {})
    }
  });

  return { skipped: false, ...result };
};

const processDueScheduledReports = async () => {
  try {
    const now = new Date();
    const enabledSchedules = await ScheduledReport.find({ enabled: true }).lean();
    const results = [];

    for (const schedule of enabledSchedules) {
      const periodKey = getPeriodKey(schedule.frequency, now);
      if (schedule.lastSentDateKey === periodKey) continue;
      if (!isScheduleDueNow(schedule, now)) continue;

      const execRes = await executeSchedule(schedule, { forceRun: false });
      results.push({ scheduleId: schedule._id, ...execRes });
    }

    return results;
  } catch (err) {
    console.error('Scheduled report processor error:', err.message);
    return [];
  }
};

const startScheduler = () => {
  if (cronTask) return cronTask;
  cronTask = cron.schedule('* * * * *', () => {
    processDueScheduledReports();
  });
  return cronTask;
};

const stopScheduler = () => {
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
  }
};

module.exports = {
  getPeriodKey,
  isScheduleDueNow,
  executeSchedule,
  processDueScheduledReports,
  startScheduler,
  stopScheduler
};
