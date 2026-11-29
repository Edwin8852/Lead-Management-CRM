const express = require('express');
const router = express.Router();
const {
  getDashboardSummary,
  getLeadsByStatus,
  getRecentLeads,
  getDashboardFollowUps,
  getDashboardTasks
} = require('../controllers/dashboardController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('admin', 'manager', 'sales_executive'));

// GET /api/dashboard/summary - Role-based CRM metrics & KPIs
router.get('/summary', getDashboardSummary);

// GET /api/dashboard/leads-by-status - Leads distribution by status
router.get('/leads-by-status', getLeadsByStatus);

// GET /api/dashboard/recent-leads - Most recently created leads
router.get('/recent-leads', getRecentLeads);

// GET /api/dashboard/follow-ups - Upcoming and overdue follow-ups
router.get('/follow-ups', getDashboardFollowUps);

// GET /api/dashboard/tasks - Assigned tasks scoped to authenticated user/team
router.get('/tasks', getDashboardTasks);

module.exports = router;
