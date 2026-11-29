const express = require('express');
const router = express.Router();
const {
  createCustomer,
  getCustomers,
  getCustomerById,
  getCustomerPortalProfile,
  getCustomerPortalDashboard,
  getCustomerPortalFollowUps,
  createCustomerContactRequest,
  getCustomerContactRequests,
  updateCustomer,
  deleteCustomer,
  convertLeadToCustomer,
  resendCustomerInvitation,
  regenerateCustomerInvitation
} = require('../controllers/customerController');
const {
  validate,
  createCustomerRules,
  updateCustomerRules,
  customerIdRules,
  convertLeadRules,
  createContactRequestRules
} = require('../validators/customerValidator');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);

// Customer Self-Service Portal Routes (Customer role only; strictly scoped to JWT customer _id)
router.get('/portal/me', authorize('customer'), getCustomerPortalProfile);
router.get('/portal/dashboard', authorize('customer'), getCustomerPortalDashboard);
router.get('/portal/follow-ups', authorize('customer'), getCustomerPortalFollowUps);
router.post('/portal/contact-requests', authorize('customer'), createContactRequestRules, validate, createCustomerContactRequest);
router.get('/portal/contact-requests', authorize('customer'), getCustomerContactRequests);

// POST /api/customers/convert/:leadId - Convert a lead into a customer
router.post('/convert/:leadId', authorize('admin', 'manager', 'sales_executive'), convertLeadRules, validate, convertLeadToCustomer);

// POST /api/customers - Create customer
router.post('/', authorize('admin', 'manager', 'sales_executive'), createCustomerRules, validate, createCustomer);

// GET /api/customers - Get all customers (RBAC scoped)
router.get('/', authorize('admin', 'manager', 'sales_executive'), getCustomers);

// GET /api/customers/:id - Get single customer
router.get('/:id', authorize('admin', 'manager', 'sales_executive'), customerIdRules, validate, getCustomerById);

// POST /api/customers/:id/resend-invitation - Admin & Manager resend portal activation email safely (with hybrid manual link fallback)
router.post('/:id/resend-invitation', authorize('admin', 'manager'), customerIdRules, validate, resendCustomerInvitation);

// POST /api/customers/:id/regenerate-invitation - Admin & Manager regenerate manual secure invitation token offline
router.post('/:id/regenerate-invitation', authorize('admin', 'manager'), customerIdRules, validate, regenerateCustomerInvitation);

// PUT /api/customers/:id - Update customer (Admin & Manager only; blocked for Sales Executives)
router.put('/:id', authorize('admin', 'manager'), updateCustomerRules, validate, updateCustomer);

// PATCH /api/customers/:id - Partial update customer (Admin & Manager only; blocked for Sales Executives)
router.patch('/:id', authorize('admin', 'manager'), updateCustomerRules, validate, updateCustomer);

// DELETE /api/customers/:id - Delete customer (Admin & Manager only; blocked for Sales Executives)
router.delete('/:id', authorize('admin', 'manager'), customerIdRules, validate, deleteCustomer);

module.exports = router;
