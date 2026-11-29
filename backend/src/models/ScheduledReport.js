const mongoose = require('mongoose');

const SCHEDULE_REPORT_TYPES = [
  'Overall CRM Report',
  'Lead Status Report',
  'Lead Source Report',
  'Sales Performance Report',
  'Lead Conversion Report',
  'Follow-up Report',
  'Overdue Follow-up Report'
];

const SCHEDULE_FREQUENCIES = ['Daily', 'Weekly', 'Monthly'];
const SCHEDULE_FILE_FORMATS = ['PDF', 'Excel'];

const scheduledReportSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      default: '',
      maxlength: [120, 'Schedule name cannot exceed 120 characters']
    },
    reportType: {
      type: String,
      required: [true, 'Report type is required'],
      enum: SCHEDULE_REPORT_TYPES
    },
    fileFormat: {
      type: String,
      required: true,
      enum: SCHEDULE_FILE_FORMATS,
      default: 'PDF'
    },
    recipientUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Authorized CRM recipient is required']
    },
    recipientEmail: {
      type: String,
      required: [true, 'Recipient email is required'],
      trim: true,
      lowercase: true
    },
    frequency: {
      type: String,
      required: [true, 'Schedule frequency is required'],
      enum: SCHEDULE_FREQUENCIES
    },
    deliveryTime: {
      type: String,
      required: [true, 'Delivery time (HH:MM) is required'],
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Delivery time must be in HH:MM (24-hour) format']
    },
    dayOfWeek: {
      type: Number,
      min: 0,
      max: 6,
      default: 1 // Monday (for Weekly schedules)
    },
    dayOfMonth: {
      type: Number,
      min: 1,
      max: 28,
      default: 1 // 1st of month (for Monthly schedules)
    },
    enabled: {
      type: Boolean,
      default: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    lastSentDateKey: {
      type: String,
      default: ''
    },
    lastRunAt: {
      type: Date,
      default: null
    },
    lastStatus: {
      type: String,
      enum: ['', 'Sent', 'Failed'],
      default: ''
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

scheduledReportSchema.index({ enabled: 1, frequency: 1 });
scheduledReportSchema.index({ recipientUser: 1 });

const ScheduledReport = mongoose.model('ScheduledReport', scheduledReportSchema);

module.exports = {
  ScheduledReport,
  SCHEDULE_REPORT_TYPES,
  SCHEDULE_FREQUENCIES,
  SCHEDULE_FILE_FORMATS
};
