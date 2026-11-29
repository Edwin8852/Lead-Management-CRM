const { Activity } = require('../models/Activity');

/**
 * Records a CRM activity log entry without interrupting primary business transactions
 * if logging fails (errors are caught and logged safely).
 */
const recordActivity = async ({
  activityType,
  description,
  leadId = null,
  customerId = null,
  followUpId = null,
  performedBy,
  metadata = {}
}) => {
  if (!performedBy) return null;

  try {
    return await Activity.create({
      activityType,
      description,
      leadId,
      customerId,
      followUpId,
      performedBy,
      metadata
    });
  } catch (err) {
    console.error(`[ActivityLogger] Failed to record ${activityType}:`, err.message);
    return null;
  }
};

module.exports = {
  recordActivity
};
