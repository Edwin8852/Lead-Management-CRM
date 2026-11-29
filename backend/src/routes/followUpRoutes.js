const express = require('express');
const router = express.Router();
const {
  createFollowUp,
  getFollowUpsByLead,
  getFollowUpById,
  getFollowUps,
  updateFollowUp,
  completeFollowUp,
  deleteFollowUp
} = require('../controllers/followUpController');
const {
  validate,
  createFollowUpRules,
  updateFollowUpRules,
  completeFollowUpRules,
  followUpIdRules,
  leadParamRules
} = require('../validators/followUpValidator');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('admin', 'manager', 'sales_executive'));

// POST /api/followups - Create follow-up
router.post('/', createFollowUpRules, validate, createFollowUp);

// GET /api/followups - Get all follow-ups with pagination, filters & overdue flag
router.get('/', getFollowUps);

// GET /api/followups/lead/:leadId - Get all follow-ups for a lead (placed before /:id)
router.get('/lead/:leadId', leadParamRules, validate, getFollowUpsByLead);

// GET /api/followups/:id - Get single follow-up by ID
router.get('/:id', followUpIdRules, validate, getFollowUpById);

// PUT /api/followups/:id - Update follow-up
router.put('/:id', updateFollowUpRules, validate, updateFollowUp);

// PATCH /api/followups/:id/complete - Mark follow-up completed
router.patch('/:id/complete', completeFollowUpRules, validate, completeFollowUp);

// DELETE /api/followups/:id - Delete follow-up
router.delete('/:id', followUpIdRules, validate, deleteFollowUp);

module.exports = router;
