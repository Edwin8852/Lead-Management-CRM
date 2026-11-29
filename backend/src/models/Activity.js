const mongoose = require('mongoose');

const ACTIVITY_TYPES = [
  'LEAD_CREATED',
  'LEAD_UPDATED',
  'LEAD_ASSIGNED',
  'LEAD_STATUS_CHANGED',
  'LEAD_CONVERTED',
  'LEAD_DELETED',
  'CUSTOMER_CREATED',
  'CUSTOMER_UPDATED',
  'CUSTOMER_DELETED',
  'FOLLOWUP_CREATED',
  'FOLLOWUP_UPDATED',
  'FOLLOWUP_COMPLETED',
  'FOLLOWUP_DELETED',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_DELETED',
  'CUSTOMER_INVITATION_SENT',
  'CUSTOMER_INVITATION_FAILED',
  'TASK_CREATED',
  'TASK_ASSIGNED',
  'TASK_STATUS_CHANGED',
  'TASK_UPDATED',
  'TASK_DELETED',
  'REPORT_EMAILED',
  'EMAIL_SETTINGS_UPDATED',
  'SCHEDULED_REPORT_CREATED',
  'SCHEDULED_REPORT_UPDATED',
  'OTHER'
];

const activitySchema = new mongoose.Schema(
  {
    activityType: {
      type: String,
      required: [true, 'Activity type is required'],
      enum: {
        values: ACTIVITY_TYPES,
        message: 'Invalid activity type: {VALUE}'
      }
    },
    description: {
      type: String,
      required: [true, 'Activity description is required'],
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters']
    },
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
      default: null,
      index: true
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
      index: true
    },
    followUpId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FollowUp',
      default: null
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Performed by user ID is required'],
      index: true
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Indexes for timeline queries and filters
activitySchema.index({ createdAt: -1 });
activitySchema.index({ activityType: 1, createdAt: -1 });
activitySchema.index({ performedBy: 1, createdAt: -1 });
activitySchema.index({ leadId: 1, createdAt: -1 });
activitySchema.index({ customerId: 1, createdAt: -1 });

const Activity = mongoose.model('Activity', activitySchema);

module.exports = {
  Activity,
  ACTIVITY_TYPES
};
