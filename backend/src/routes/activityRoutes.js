const express = require('express');
const router = express.Router();
const {
  createActivity,
  getActivities,
  getActivityById,
  rejectAuditModification
} = require('../controllers/activityController');
const {
  validate,
  createActivityRules,
  activityIdRules
} = require('../validators/activityValidator');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('admin', 'manager', 'sales_executive'));

// POST /api/activities - Record manual activity
router.post('/', createActivityRules, validate, createActivity);

// GET /api/activities - List CRM activities with filters and RBAC scoping
router.get('/', getActivities);

// GET /api/activities/:id - Get single activity
router.get('/:id', activityIdRules, validate, getActivityById);

// Audit Integrity: Block modification/deletion of audit logs
router.put('/:id', rejectAuditModification);
router.patch('/:id', rejectAuditModification);
router.delete('/:id', rejectAuditModification);

module.exports = router;
