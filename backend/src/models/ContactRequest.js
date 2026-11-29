const mongoose = require('mongoose');

const CONTACT_REQUEST_CATEGORIES = [
  'Profile Correction',
  'Follow-up Request',
  'General Enquiry',
  'Technical Support',
  'Other'
];

const CONTACT_REQUEST_STATUSES = ['Pending', 'In Review', 'Resolved', 'Closed'];

const contactRequestSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'Customer ID is required'],
      index: true
    },
    assignedRepresentativeId: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'assignedToModel',
      default: null
    },
    assignedToModel: {
      type: String,
      enum: ['User', 'SalesExecutive'],
      default: 'User'
    },
    subject: {
      type: String,
      required: [true, 'Subject is required'],
      trim: true,
      minlength: [3, 'Subject must be at least 3 characters'],
      maxlength: [150, 'Subject cannot exceed 150 characters']
    },
    category: {
      type: String,
      required: [true, 'Request category is required'],
      enum: {
        values: CONTACT_REQUEST_CATEGORIES,
        message: 'Invalid contact request category: {VALUE}'
      }
    },
    message: {
      type: String,
      required: [true, 'Message is required'],
      trim: true,
      minlength: [10, 'Message must be at least 10 characters'],
      maxlength: [2000, 'Message cannot exceed 2000 characters']
    },
    status: {
      type: String,
      enum: {
        values: CONTACT_REQUEST_STATUSES,
        message: 'Invalid contact request status: {VALUE}'
      },
      default: 'Pending'
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

contactRequestSchema.index({ customerId: 1, createdAt: -1 });
contactRequestSchema.index({ status: 1, createdAt: -1 });

const ContactRequest = mongoose.model('ContactRequest', contactRequestSchema);

module.exports = {
  ContactRequest,
  CONTACT_REQUEST_CATEGORIES,
  CONTACT_REQUEST_STATUSES
};
