const mongoose = require('mongoose');

const LEAD_STATUS = ['New', 'Contacted', 'Interested', 'Qualified', 'Converted', 'Lost'];
const LEAD_PRIORITIES = ['Low', 'Medium', 'High'];
const LEAD_SOURCES = [
  'Website',
  'Referral',
  'Social Media',
  'LinkedIn',
  'Cold Call',
  'Email Campaign',
  'Advertisement',
  'Walk-in',
  'Other'
];

const leadSchema = new mongoose.Schema(
  {
    customerName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      maxlength: [100, 'Customer name cannot exceed 100 characters']
    },
    companyName: {
      type: String,
      trim: true,
      default: '',
      maxlength: [150, 'Company name cannot exceed 150 characters']
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      validate: {
        validator: function (v) {
          if (!v || v.trim() === '') return true; // Optional field
          return /^\S+@\S+\.\S+$/.test(v);
        },
        message: 'Please enter a valid email address'
      }
    },
    phoneNumber: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true
    },
    leadSource: {
      type: String,
      enum: {
        values: LEAD_SOURCES,
        message: 'Invalid lead source: {VALUE}'
      },
      default: 'Other'
    },
    interestedService: {
      type: String,
      trim: true,
      default: ''
    },
    leadStatus: {
      type: String,
      enum: {
        values: LEAD_STATUS,
        message: 'Invalid lead status: {VALUE}'
      },
      default: 'New'
    },
    priority: {
      type: String,
      enum: {
        values: LEAD_PRIORITIES,
        message: 'Invalid priority: {VALUE}'
      },
      default: 'Medium'
    },
    assignedSalesExecutive: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'assignedToModel',
      default: null
    },
    assignedToModel: {
      type: String,
      enum: ['User', 'SalesExecutive'],
      default: 'User'
    },
    notes: {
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

// Indexes for fast search, filter, and sorting
leadSchema.index({ customerName: 1 });
leadSchema.index({ companyName: 1 });
leadSchema.index({ email: 1 });
leadSchema.index({ phoneNumber: 1 });
leadSchema.index({ leadStatus: 1 });
leadSchema.index({ leadSource: 1 });
leadSchema.index({ priority: 1 });
leadSchema.index({ assignedSalesExecutive: 1 });
leadSchema.index({ createdAt: -1 });
leadSchema.index({ nextFollowUpDate: 1 });

// Compound text index for general keyword search
leadSchema.index(
  {
    customerName: 'text',
    companyName: 'text',
    phoneNumber: 'text'
  },
  {
    weights: {
      customerName: 3,
      companyName: 2,
      phoneNumber: 1
    },
    name: 'LeadTextIndex'
  }
);

const Lead = mongoose.model('Lead', leadSchema);

module.exports = {
  Lead,
  LEAD_STATUS,
  LEAD_PRIORITIES,
  LEAD_SOURCES
};
