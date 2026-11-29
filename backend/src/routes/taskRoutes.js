const express = require('express');
const router = express.Router();
const {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  assignTask,
  updateTaskStatus,
  deleteTask
} = require('../controllers/taskController');
const {
  validate,
  createTaskRules,
  updateTaskRules,
  updateTaskStatusRules,
  assignTaskRules,
  taskIdRules
} = require('../validators/taskValidator');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorize('admin', 'manager', 'sales_executive'));

// GET /api/tasks - List tasks scoped strictly by role (Sales Exec -> own assignedTo only)
router.get('/', getTasks);

// GET /api/tasks/:id - View single task scoped by role/assignment
router.get('/:id', taskIdRules, validate, getTaskById);

// POST /api/tasks - Create & assign task (Admin & Manager only)
router.post('/', authorize('admin', 'manager'), createTaskRules, validate, createTask);

// PUT /api/tasks/:id - Edit task (Admin & Manager only)
router.put('/:id', authorize('admin', 'manager'), updateTaskRules, validate, updateTask);

// PATCH /api/tasks/:id/assign - Reassign task (Admin & Manager only)
router.patch('/:id/assign', authorize('admin', 'manager'), assignTaskRules, validate, assignTask);

// PATCH /api/tasks/:id/status - Update status (Admin, Manager, or assigned Sales Executive)
router.patch('/:id/status', updateTaskStatusRules, validate, updateTaskStatus);

// DELETE /api/tasks/:id - Delete task (Admin & Manager only)
router.delete('/:id', authorize('admin', 'manager'), taskIdRules, validate, deleteTask);

module.exports = router;
