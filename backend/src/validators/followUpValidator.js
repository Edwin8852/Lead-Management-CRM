const { body, param } = require('express-validator');
const { FOLLOW_UP_TYPES, FOLLOW_UP_STATUS } = require('../models/FollowUp');
const { validate } = require('./leadValidator');

/**
 * Validation rules for creating a Follow-Up
 * Requires either leadId or customerId.
 */
const createFollowUpRules = [
  body('leadId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Lead ID format'),

  body('customerId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Customer ID format'),

  body()
    .custom((value) => {
      if (!value.leadId && !value.customerId) {
        throw new Error('Either leadId or customerId is required');
      }
      return true;
    }),

  body('assignedSalesExecutive')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Sales Executive ID format'),

  body('followUpDate')
    .notEmpty()
    .withMessage('Follow-up date is required')
    .isISO8601()
    .withMessage('Follow-up date must be a valid ISO 8601 date (YYYY-MM-DD)'),

  body('followUpTime')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 20 })
    .withMessage('Follow-up time cannot exceed 20 characters'),

  body('followUpType')
    .notEmpty()
    .withMessage('Follow-up type is required')
    .isIn(FOLLOW_UP_TYPES)
    .withMessage(`Follow-up type must be one of: ${FOLLOW_UP_TYPES.join(', ')}`),

  body('discussionNotes')
    .trim()
    .notEmpty()
    .withMessage('Discussion notes are required')
    .isLength({ max: 3000 })
    .withMessage('Discussion notes cannot exceed 3000 characters'),

  body('followUpStatus')
    .optional()
    .isIn(FOLLOW_UP_STATUS)
    .withMessage(`Follow-up status must be one of: ${FOLLOW_UP_STATUS.join(', ')}`),

  body('outcome')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Outcome cannot exceed 1000 characters'),

  body('nextFollowUpDate')
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage('Next follow-up date must be a valid ISO 8601 date')
];

/**
 * Validation rules for updating a Follow-Up
 */
const updateFollowUpRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Follow-up ID format'),

  body('followUpDate')
    .optional()
    .isISO8601()
    .withMessage('Follow-up date must be a valid ISO 8601 date'),

  body('followUpTime')
    .optional()
    .trim()
    .isLength({ max: 20 })
    .withMessage('Follow-up time cannot exceed 20 characters'),

  body('followUpType')
    .optional()
    .isIn(FOLLOW_UP_TYPES)
    .withMessage(`Follow-up type must be one of: ${FOLLOW_UP_TYPES.join(', ')}`),

  body('discussionNotes')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Discussion notes cannot be empty'),

  body('followUpStatus')
    .optional()
    .isIn(FOLLOW_UP_STATUS)
    .withMessage(`Follow-up status must be one of: ${FOLLOW_UP_STATUS.join(', ')}`),

  body('outcome')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Outcome cannot exceed 1000 characters'),

  body('assignedSalesExecutive')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Sales Executive ID format'),

  body('nextFollowUpDate')
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage('Next follow-up date must be a valid ISO 8601 date')
];

const completeFollowUpRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Follow-up ID format'),

  body('outcome')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Outcome cannot exceed 1000 characters'),

  body('discussionNotes')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Discussion notes cannot be empty'),

  body('nextFollowUpDate')
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage('Next follow-up date must be a valid ISO 8601 date')
];

const followUpIdRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Follow-up ID format')
];

const leadParamRules = [
  param('leadId')
    .isMongoId()
    .withMessage('Invalid Lead ID format')
];

module.exports = {
  validate,
  createFollowUpRules,
  updateFollowUpRules,
  completeFollowUpRules,
  followUpIdRules,
  leadParamRules
};
