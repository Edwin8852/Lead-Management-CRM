const express = require('express');
const router = express.Router();
const {
  createLead,
  getLeads,
  getLeadById,
  updateLead,
  assignLead,
  updateLeadStatus,
  deleteLead
} = require('../controllers/leadController');
const { convertLeadToCustomer } = require('../controllers/customerController');
const {
  validate,
  createLeadRules,
  updateLeadRules,
  assignLeadRules,
  updateLeadStatusRules,
  leadIdRules
} = require('../validators/leadValidator');
const { convertBodyRules } = require('../validators/customerValidator');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('admin', 'manager', 'sales_executive'));

// POST /api/leads - Create lead
router.post('/', createLeadRules, validate, createLead);

// GET /api/leads - Get all leads (RBAC scoped)
router.get('/', getLeads);

// GET /api/leads/:id - Get single lead with follow-up history
router.get('/:id', leadIdRules, validate, getLeadById);

// PUT /api/leads/:id - Update lead
router.put('/:id', updateLeadRules, validate, updateLead);

// PATCH /api/leads/:id/assign - Assign or reassign lead (Admin & Manager only)
router.patch('/:id/assign', authorize('admin', 'manager'), assignLeadRules, validate, assignLead);

// PATCH /api/leads/:id/status - Update lead status
router.patch('/:id/status', updateLeadStatusRules, validate, updateLeadStatus);

// POST /api/leads/:id/convert - Convert lead to customer
router.post('/:id/convert', leadIdRules, ...convertBodyRules, validate, convertLeadToCustomer);

// DELETE /api/leads/:id - Delete lead and cascade delete follow-ups (Admin & Manager only)
router.delete('/:id', authorize('admin', 'manager'), leadIdRules, validate, deleteLead);

module.exports = router;
