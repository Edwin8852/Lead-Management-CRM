const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const CUSTOMER_STATUS = ['Active', 'Inactive', 'Churned'];
const INVITATION_STATUSES = ['Not Sent', 'PENDING', 'ACCEPTED', 'EXPIRED', 'Sent', 'Failed', 'Skipped', 'Activated'];
const EMAIL_DELIVERY_STATUSES = ['NOT_SENT', 'SENT', 'FAILED', 'SKIPPED'];

const customerSchema = new mongoose.Schema(
  {
    customerName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      maxlength: [100, 'Customer name cannot exceed 100 characters']
    },
    phoneNumber: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      validate: {
        validator: function (v) {
          if (!v || v.trim() === '') return true;
          return /^\S+@\S+\.\S+$/.test(v);
        },
        message: 'Please enter a valid email address'
      }
    },
    companyName: {
      type: String,
      trim: true,
      default: '',
      maxlength: [150, 'Company name cannot exceed 150 characters']
    },
    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Address cannot exceed 500 characters']
    },
    sourceLead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
      default: null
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
    customerStatus: {
      type: String,
      enum: {
        values: CUSTOMER_STATUS,
        message: 'Invalid customer status: {VALUE}'
      },
      default: 'Active'
    },
    portalPassword: {
      type: String,
      select: false,
      default: ''
    },
    activationTokenHash: {
      type: String,
      select: false,
      default: ''
    },
    activationTokenExpires: {
      type: Date,
      select: false,
      default: null
    },
    isPortalActivated: {
      type: Boolean,
      default: false
    },
    profileImage: {
      type: String,
      trim: true,
      default: ''
    },
    profileImagePublicId: {
      type: String,
      trim: true,
      default: '',
      select: false
    },
    invitationStatus: {
      status: {
        type: String,
        enum: INVITATION_STATUSES,
        default: 'Not Sent'
      },
      emailDeliveryStatus: {
        type: String,
        enum: EMAIL_DELIVERY_STATUSES,
        default: 'NOT_SENT'
      },
      createdAt: {
        type: Date,
        default: null
      },
      expiresAt: {
        type: Date,
        default: null
      },
      acceptedAt: {
        type: Date,
        default: null
      },
      lastAttemptAt: {
        type: Date,
        default: null
      },
      lastError: {
        type: String,
        trim: true,
        default: ''
      }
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
customerSchema.index({ customerName: 1 });
customerSchema.index({ companyName: 1 });
customerSchema.index({ phoneNumber: 1 });
customerSchema.index({ customerStatus: 1 });
customerSchema.index({ assignedSalesExecutive: 1 });
customerSchema.index({ createdAt: -1 });
customerSchema.index({ 'invitationStatus.status': 1 });
customerSchema.index(
  { activationTokenHash: 1 },
  {
    partialFilterExpression: { activationTokenHash: { $gt: '' } },
    name: 'customer_invitation_token_hash_idx'
  }
);

// Partial unique index to prevent duplicate lead-to-customer conversions atomically
customerSchema.index(
  { sourceLead: 1 },
  {
    unique: true,
    partialFilterExpression: { sourceLead: { $type: 'objectId' } },
    name: 'unique_source_lead_conversion'
  }
);

// Partial unique index on non-empty emails to prevent duplicate customer emails
customerSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: { email: { $gt: '' } },
    name: 'unique_customer_email'
  }
);

customerSchema.pre('save', async function (next) {
  if (!this.isModified('portalPassword') || !this.portalPassword) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.portalPassword = await bcrypt.hash(this.portalPassword, salt);
  next();
});

customerSchema.methods.matchPortalPassword = async function (enteredPassword) {
  if (!this.portalPassword || !enteredPassword) return false;
  return await bcrypt.compare(enteredPassword, this.portalPassword);
};

const Customer = mongoose.model('Customer', customerSchema);

module.exports = {
  Customer,
  CUSTOMER_STATUS,
  INVITATION_STATUSES,
  EMAIL_DELIVERY_STATUSES
};
