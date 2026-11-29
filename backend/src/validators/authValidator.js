const { body, param } = require('express-validator');
const { USER_ROLES } = require('../models/User');
const { validate } = require('./leadValidator');

/**
 * Validation rules for one-time First ADMIN Setup
 */
const setupAdminRules = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long')
];

/**
 * Validation rules for public user registration
 * Public users cannot select elevated roles (admin/manager).
 */
const registerRules = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),

  body('role')
    .optional()
    .custom((value) => {
      if (['admin', 'manager'].includes(value)) {
        throw new Error('Privilege escalation rejected: Public registration cannot assign admin or manager roles');
      }
      return true;
    })
];

/**
 * Validation rules for user login
 */
const loginRules = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .notEmpty()
    .withMessage('Password is required')
];

/**
 * Validation rules for Admin creating a user
 * Note: Admin is allowed to create MANAGER or SALES_EXECUTIVE accounts only.
 * Creating an additional ADMIN is strictly prohibited.
 */
const adminCreateUserRules = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .optional({ checkFalsy: true })
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),

  body('sendInvitation')
    .optional()
    .isBoolean()
    .withMessage('sendInvitation must be a boolean'),

  body('password').custom((value, { req }) => {
    if (!value && !req.body.sendInvitation) {
      throw new Error('Password is required unless sending an invitation email');
    }
    return true;
  }),

  body('phoneNumber')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ max: 30 })
    .withMessage('Phone number cannot exceed 30 characters'),

  body('role')
    .notEmpty()
    .withMessage('Role is required')
    .isIn(['manager', 'sales_executive'])
    .withMessage('Role must be either manager or sales_executive. Creating another ADMIN is prohibited.'),

  body('managerId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid managerId format')
];

/**
 * Validation rules for updating a user
 */
const updateUserRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid User ID format'),

  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Name cannot be empty')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),

  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('phoneNumber')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ max: 30 })
    .withMessage('Phone number cannot exceed 30 characters'),

  body('role')
    .optional()
    .isIn(['manager', 'sales_executive'])
    .withMessage('Role can only be changed to manager or sales_executive. Promoting to ADMIN is prohibited.'),

  body('managerId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid managerId format'),

  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean')
];

module.exports = {
  setupAdminRules,
  registerRules,
  loginRules,
  adminCreateUserRules,
  updateUserRules,
  validate
};
