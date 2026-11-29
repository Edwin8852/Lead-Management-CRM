const { body, param } = require('express-validator');
const { ACTIVITY_TYPES } = require('../models/Activity');
const { validate } = require('./leadValidator');

const createActivityRules = [
  body('activityType')
    .optional()
    .isIn(ACTIVITY_TYPES)
    .withMessage(`Activity type must be one of: ${ACTIVITY_TYPES.join(', ')}`),

  body('description')
    .trim()
    .notEmpty()
    .withMessage('Activity description is required')
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters'),

  body('leadId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Lead ID format'),

  body('customerId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Customer ID format'),

  body('followUpId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Follow-up ID format')
];

const activityIdRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Activity ID format')
];

module.exports = {
  validate,
  createActivityRules,
  activityIdRules
};
