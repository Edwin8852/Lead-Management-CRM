const express = require('express');
const router = express.Router();
const {
  sendReportNow,
  downloadReportFile,
  getEmailHistory,
  getSchedules,
  createSchedule,
  updateSchedule,
  toggleSchedule,
  deleteSchedule,
  runScheduleNow,
  getEmailSettings,
  updateEmailSettings,
  sendSmtpTestEmail
} = require('../controllers/emailReportController');
const { mongoIdParamRule, validate } = require('../validators/leadValidator');
const { protect, authorize } = require('../middleware/authMiddleware');

// Strict Admin-only boundary for all Email, Scheduled Report, History & SMTP configuration endpoints
router.use(protect, authorize('admin'));

// Manual Report Sending & Download
router.post('/send', sendReportNow);
router.post('/download', downloadReportFile);

// Email History Audit Log
router.get('/history', getEmailHistory);

// Scheduled Reports CRUD & Execution
router.get('/schedules', getSchedules);
router.post('/schedules', createSchedule);
router.put('/schedules/:id', mongoIdParamRule('id'), validate, updateSchedule);
router.patch('/schedules/:id/toggle', mongoIdParamRule('id'), validate, toggleSchedule);
router.delete('/schedules/:id', mongoIdParamRule('id'), validate, deleteSchedule);
router.post('/schedules/:id/run', mongoIdParamRule('id'), validate, runScheduleNow);

// SMTP Email Settings & Test
router.get('/settings', getEmailSettings);
router.put('/settings', updateEmailSettings);
router.post('/settings/test', sendSmtpTestEmail);

module.exports = router;
