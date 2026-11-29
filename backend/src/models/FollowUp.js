const mongoose = require('mongoose');

const FOLLOW_UP_TYPES = ['Phone Call', 'Email', 'Meeting', 'WhatsApp', 'Other'];
const FOLLOW_UP_STATUS = ['Completed', 'Pending', 'Cancelled'];

const followUpSchema = new mongoose.Schema(
  {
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
    assignedSalesExecutive: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'assignedToModel',
      default: null,
      index: true
    },
    assignedToModel: {
      type: String,
      enum: ['User', 'SalesExecutive'],
      default: 'User'
    },
    followUpDate: {
      type: Date,
      required: [true, 'Follow-up date is required']
    },
    followUpTime: {
      type: String,
      trim: true,
      default: ''
    },
    followUpType: {
      type: String,
      required: [true, 'Follow-up type is required'],
      enum: {
        values: FOLLOW_UP_TYPES,
        message: 'Invalid follow-up type: {VALUE}'
      },
      default: 'Phone Call'
    },
    discussionNotes: {
      type: String,
      required: [true, 'Discussion notes are required'],
      trim: true
    },
    followUpStatus: {
      type: String,
      enum: {
        values: FOLLOW_UP_STATUS,
        message: 'Invalid follow-up status: {VALUE}'
      },
      default: 'Pending'
    },
    outcome: {
      type: String,
      trim: true,
      default: ''
    },
    nextFollowUpDate: {
      type: Date,
      default: null
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Indexes
followUpSchema.index({ leadId: 1, followUpDate: -1 });
followUpSchema.index({ customerId: 1, followUpDate: -1 });
followUpSchema.index({ followUpStatus: 1, followUpDate: 1 });
followUpSchema.index({ assignedSalesExecutive: 1, followUpDate: -1 });
followUpSchema.index({ createdAt: -1 });

const FollowUp = mongoose.model('FollowUp', followUpSchema);

module.exports = {
  FollowUp,
  FOLLOW_UP_TYPES,
  FOLLOW_UP_STATUS
};
