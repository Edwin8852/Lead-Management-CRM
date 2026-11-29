const mongoose = require('mongoose');

const salesExecutiveSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Sales executive name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address']
    },
    phoneNumber: {
      type: String,
      trim: true,
      default: ''
    },
    designation: {
      type: String,
      trim: true,
      default: 'Sales Executive'
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Indexes
salesExecutiveSchema.index({ isActive: 1 });
salesExecutiveSchema.index({ name: 1 });

const SalesExecutive = mongoose.model('SalesExecutive', salesExecutiveSchema);

module.exports = SalesExecutive;
