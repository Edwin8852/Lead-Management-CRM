const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { Counter, formatUserCode } = require('./Counter');

const USER_ROLES = ['admin', 'manager', 'sales_executive'];

const userSchema = new mongoose.Schema(
  {
    userCode: {
      type: String,
      required: [true, 'User code is required'],
      unique: true,
      trim: true,
      uppercase: true,
      match: [/^USR-\d{4,}$/, 'User code must follow format USR-0001']
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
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
      default: '',
      maxlength: [30, 'Phone number cannot exceed 30 characters']
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters long'],
      select: false // Exclude password from standard queries
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Invalid user role: {VALUE}'
      },
      default: 'sales_executive'
    },
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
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
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Indexes
userSchema.index({ isActive: 1 });
userSchema.index({ managerId: 1 });

// Partial Unique Index: Strictly enforces AT MOST ONE user with role 'admin' in the entire database
// Any concurrent or second document with role 'admin' triggers an immediate MongoDB E11000 duplicate key error
userSchema.index(
  { role: 1 },
  {
    unique: true,
    partialFilterExpression: { role: 'admin' },
    name: 'unique_single_admin_role'
  }
);

// Pre-validate hook: Atomically generate sequential USR-XXXX code for new users
userSchema.pre('validate', async function (next) {
  try {
    if (this.isNew && !this.userCode) {
      const nextSeq = await Counter.getNextSequence('userCode');
      this.userCode = formatUserCode(nextSeq);
    }
    next();
  } catch (err) {
    next(err);
  }
});

// Pre-save hook: Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare entered password with hashed password in database
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model('User', userSchema);

module.exports = {
  User,
  USER_ROLES
};
