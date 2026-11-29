const express = require('express');
const router = express.Router();
const {
  createSalesExecutive,
  getSalesExecutives,
  getSalesExecutiveById,
  updateSalesExecutive,
  deleteSalesExecutive
} = require('../controllers/salesExecutiveController');
const {
  validate,
  salesExecutiveRules,
  updateSalesExecutiveRules,
  mongoIdParamRule
} = require('../validators/leadValidator');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('admin', 'manager', 'sales_executive'));

// POST /api/sales-executives (Admin & Manager only)
router.post('/', authorize('admin', 'manager'), salesExecutiveRules, validate, createSalesExecutive);

// GET /api/sales-executives
router.get('/', getSalesExecutives);

// GET /api/sales-executives/:id
router.get('/:id', mongoIdParamRule('id'), validate, getSalesExecutiveById);

// PUT /api/sales-executives/:id (Admin & Manager only)
router.put('/:id', authorize('admin', 'manager'), updateSalesExecutiveRules, validate, updateSalesExecutive);

// DELETE /api/sales-executives/:id (Admin & Manager only)
router.delete('/:id', authorize('admin', 'manager'), mongoIdParamRule('id'), validate, deleteSalesExecutive);

module.exports = router;
