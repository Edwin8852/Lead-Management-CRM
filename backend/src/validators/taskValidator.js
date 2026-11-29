const { body, param } = require('express-validator');
const { TASK_PRIORITIES, TASK_STATUSES } = require('../models/Task');
const { validate } = require('./leadValidator');

const createTaskRules = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Task title is required')
    .isLength({ max: 150 })
    .withMessage('Task title cannot exceed 150 characters'),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description cannot exceed 2000 characters'),

  body('priority')
    .optional()
    .isIn(TASK_PRIORITIES)
    .withMessage(`Priority must be one of: ${TASK_PRIORITIES.join(', ')}`),

  body('status')
    .optional()
    .isIn(TASK_STATUSES)
    .withMessage(`Status must be one of: ${TASK_STATUSES.join(', ')}`),

  body('dueDate')
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage('Due date must be a valid ISO 8601 date'),

  body('assignedTo')
    .notEmpty()
    .withMessage('Assigned Sales Executive is required')
    .isMongoId()
    .withMessage('Invalid assigned Sales Executive ID format'),

  body('leadId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Lead ID format'),

  body('customerId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Customer ID format')
];

const updateTaskRules = [
  param('id').isMongoId().withMessage('Invalid Task ID format'),

  body('title')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Task title cannot be empty')
    .isLength({ max: 150 })
    .withMessage('Task title cannot exceed 150 characters'),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description cannot exceed 2000 characters'),

  body('priority')
    .optional()
    .isIn(TASK_PRIORITIES)
    .withMessage(`Priority must be one of: ${TASK_PRIORITIES.join(', ')}`),

  body('status')
    .optional()
    .isIn(TASK_STATUSES)
    .withMessage(`Status must be one of: ${TASK_STATUSES.join(', ')}`),

  body('dueDate')
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage('Due date must be a valid ISO 8601 date'),

  body('assignedTo')
    .optional()
    .isMongoId()
    .withMessage('Invalid assigned Sales Executive ID format')
];

const updateTaskStatusRules = [
  param('id').isMongoId().withMessage('Invalid Task ID format'),
  body('status')
    .notEmpty()
    .withMessage('Task status is required')
    .isIn(TASK_STATUSES)
    .withMessage(`Status must be one of: ${TASK_STATUSES.join(', ')}`)
];

const assignTaskRules = [
  param('id').isMongoId().withMessage('Invalid Task ID format'),
  body('assignedTo')
    .notEmpty()
    .withMessage('Assigned Sales Executive is required')
    .isMongoId()
    .withMessage('Invalid assigned Sales Executive ID format')
];

const taskIdRules = [param('id').isMongoId().withMessage('Invalid Task ID format')];

module.exports = {
  validate,
  createTaskRules,
  updateTaskRules,
  updateTaskStatusRules,
  assignTaskRules,
  taskIdRules
};
