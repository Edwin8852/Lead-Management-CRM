const mongoose = require('mongoose');

const EMAIL_REPORT_TYPES = [
  'Overall CRM Report',
  'Lead Status Report',
  'Lead Source Report',
  'Sales Performance Report',
  'Lead Conversion Report',
  'Follow-up Report',
  'Overdue Follow-up Report',
  'User Invitation',
  'Customer Invitation',
  'SMTP Test Email'
];

const ATTACHMENT_TYPES = ['PDF', 'Excel', 'None'];
const DELIVERY_STATUSES = ['Sent', 'Failed'];

const emailHistorySchema = new mongoose.Schema(
  {
    recipientUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    recipientName: {
      type: String,
      trim: true,
      default: ''
    },
    recipientEmail: {
      type: String,
      required: [true, 'Recipient email is required'],
      trim: true,
      lowercase: true,
      index: true
    },
    recipientRole: {
      type: String,
      enum: ['admin', 'manager', 'sales_executive', 'customer', 'external', ''],
      default: ''
    },
    reportType: {
      type: String,
      required: true,
      enum: EMAIL_REPORT_TYPES,
      index: true
    },
    attachmentType: {
      type: String,
      enum: ATTACHMENT_TYPES,
      default: 'None'
    },
    deliveryStatus: {
      type: String,
      enum: DELIVERY_STATUSES,
      required: true,
      index: true
    },
    scopeSummary: {
      type: String,
      trim: true,
      default: ''
    },
    errorMessage: {
      type: String,
      trim: true,
      default: ''
    },
    sentBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    isScheduled: {
      type: Boolean,
      default: false
    },
    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ScheduledReport',
      default: null
    },
    sentDate: {
      type: Date,
      default: Date.now,
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

emailHistorySchema.index({ sentDate: -1 });
emailHistorySchema.index({ reportType: 1, deliveryStatus: 1, sentDate: -1 });

const EmailHistory = mongoose.model('EmailHistory', emailHistorySchema);

module.exports = {
  EmailHistory,
  EMAIL_REPORT_TYPES,
  ATTACHMENT_TYPES,
  DELIVERY_STATUSES
};
