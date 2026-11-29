const express = require('express');
const router = express.Router();
const {
  getLeadsReport,
  getLeadStatusReport,
  getLeadSourceReport,
  getSalesPerformanceReport,
  getConversionReport,
  getFollowUpsReport,
  getOverdueFollowUpsReport
} = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('admin', 'manager', 'sales_executive'));

// GET /api/reports/leads
router.get('/leads', getLeadsReport);

// GET /api/reports/lead-status
router.get('/lead-status', getLeadStatusReport);

// GET /api/reports/lead-source
router.get('/lead-source', getLeadSourceReport);

// GET /api/reports/sales-performance
router.get('/sales-performance', getSalesPerformanceReport);

// GET /api/reports/conversions
router.get('/conversions', getConversionReport);

// GET /api/reports/follow-ups
router.get('/follow-ups', getFollowUpsReport);

// GET /api/reports/overdue-followups
router.get('/overdue-followups', getOverdueFollowUpsReport);

module.exports = router;
