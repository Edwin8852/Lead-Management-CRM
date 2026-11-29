const { body, param, validationResult } = require('express-validator');
const { LEAD_STATUS, LEAD_PRIORITIES, LEAD_SOURCES } = require('../models/Lead');
const { sendError } = require('../utils/responseHandler');

/**
 * Middleware that inspects express-validator results
 * Returns a standardized 400 Bad Request error if validation fails.
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map((err) => ({
      field: err.path || err.param,
      message: err.msg
    }));
    return sendError(res, 400, 'Validation failed', formattedErrors);
  }
  next();
};

/**
 * Validation rules for creating a Lead
 */
const createLeadRules = [
  body('customerName')
    .trim()
    .notEmpty()
    .withMessage('Customer name is required')
    .isLength({ max: 100 })
    .withMessage('Customer name cannot exceed 100 characters'),

  body('companyName')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 150 })
    .withMessage('Company name cannot exceed 150 characters'),

  body('email')
    .optional({ checkFalsy: true })
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('phoneNumber')
    .trim()
    .notEmpty()
    .withMessage('Phone number is required')
    .matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/)
    .withMessage('Please provide a valid phone number format'),

  body('leadSource')
    .optional()
    .isIn(LEAD_SOURCES)
    .withMessage(`Lead source must be one of: ${LEAD_SOURCES.join(', ')}`),

  body('interestedService')
    .optional()
    .trim()
    .isLength({ max: 150 })
    .withMessage('Interested service cannot exceed 150 characters'),

  body('leadStatus')
    .optional()
    .isIn(LEAD_STATUS)
    .withMessage(`Lead status must be one of: ${LEAD_STATUS.join(', ')}`),

  body('priority')
    .optional()
    .isIn(LEAD_PRIORITIES)
    .withMessage(`Priority must be one of: ${LEAD_PRIORITIES.join(', ')}`),

  body('assignedSalesExecutive')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Sales Executive ID format'),

  body('notes')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Notes cannot exceed 2000 characters'),

  body('nextFollowUpDate')
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage('Next follow-up date must be a valid ISO 8601 date (YYYY-MM-DD)')
];

/**
 * Validation rules for updating a Lead
 */
const updateLeadRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Lead ID format'),

  body('customerName')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Customer name cannot be empty')
    .isLength({ max: 100 })
    .withMessage('Customer name cannot exceed 100 characters'),

  body('companyName')
    .optional()
    .trim()
    .isLength({ max: 150 })
    .withMessage('Company name cannot exceed 150 characters'),

  body('email')
    .optional({ checkFalsy: true })
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('phoneNumber')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Phone number cannot be empty')
    .matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/)
    .withMessage('Please provide a valid phone number format'),

  body('leadSource')
    .optional()
    .isIn(LEAD_SOURCES)
    .withMessage(`Lead source must be one of: ${LEAD_SOURCES.join(', ')}`),

  body('interestedService')
    .optional()
    .trim(),

  body('leadStatus')
    .optional()
    .isIn(LEAD_STATUS)
    .withMessage(`Lead status must be one of: ${LEAD_STATUS.join(', ')}`),

  body('priority')
    .optional()
    .isIn(LEAD_PRIORITIES)
    .withMessage(`Priority must be one of: ${LEAD_PRIORITIES.join(', ')}`),

  body('assignedSalesExecutive')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Sales Executive ID format'),

  body('notes')
    .optional()
    .trim(),

  body('nextFollowUpDate')
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage('Next follow-up date must be a valid ISO 8601 date')
];

/**
 * Validation rules for assigning/reassigning a Lead
 */
const assignLeadRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Lead ID format'),

  body('assignedSalesExecutive')
    .notEmpty()
    .withMessage('Assigned sales executive ID is required')
    .isMongoId()
    .withMessage('Invalid Sales Executive ID format')
];

/**
 * Validation rules for updating Lead status
 */
const updateLeadStatusRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Lead ID format'),

  body('leadStatus')
    .notEmpty()
    .withMessage('Lead status is required')
    .isIn(LEAD_STATUS)
    .withMessage(`Lead status must be one of: ${LEAD_STATUS.join(', ')}`)
];

/**
 * Validation rules for Lead ID parameter
 */
const leadIdRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Lead ID format')
];

/**
 * Validation rules for Sales Executive
 */
const salesExecutiveRules = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Sales executive name is required')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('phoneNumber')
    .optional()
    .trim(),

  body('designation')
    .optional()
    .trim(),

  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean')
];

const updateSalesExecutiveRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Sales Executive ID format'),

  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Name cannot be empty'),

  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('phoneNumber')
    .optional()
    .trim(),

  body('designation')
    .optional()
    .trim(),

  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean')
];

const mongoIdParamRule = (paramName = 'id') => [
  param(paramName)
    .isMongoId()
    .withMessage(`Invalid ${paramName} format`)
];

module.exports = {
  validate,
  createLeadRules,
  updateLeadRules,
  assignLeadRules,
  updateLeadStatusRules,
  leadIdRules,
  salesExecutiveRules,
  updateSalesExecutiveRules,
  mongoIdParamRule
};
