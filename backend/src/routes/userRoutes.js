const express = require('express');
const router = express.Router();
const {
  adminCreateUser,
  getUsers,
  getUserById,
  updateUser,
  deleteUser
} = require('../controllers/authController');
const { adminCreateUserRules, updateUserRules, validate } = require('../validators/authValidator');
const { mongoIdParamRule } = require('../validators/leadValidator');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect);

// GET /api/users - List users (Admin sees all; Manager cannot see Admin)
router.get('/', authorize('admin', 'manager'), getUsers);

// GET /api/users/:id - Get single user
router.get('/:id', authorize('admin', 'manager'), mongoIdParamRule('id'), validate, getUserById);

// POST /api/users - Admin creates Manager or Sales Executive
router.post('/', authorize('admin'), adminCreateUserRules, validate, adminCreateUser);

// PUT /api/users/:id - Admin updates user
router.put('/:id', authorize('admin'), updateUserRules, validate, updateUser);

// DELETE /api/users/:id - Admin deactivates or deletes non-admin user
router.delete('/:id', authorize('admin'), mongoIdParamRule('id'), validate, deleteUser);

module.exports = router;
