const express = require('express');
const router = express.Router();
const {
  setupAdmin,
  register,
  login,
  getProfile,
  uploadMyProfileImage,
  removeMyProfileImage,
  getProfileImageById,
  adminCreateUser,
  getUsers,
  updateUser,
  validateCustomerInvitation,
  acceptCustomerInvitation,
  activateCustomerAccount,
  logout
} = require('../controllers/authController');
const { sendError } = require('../utils/responseHandler');

// Lightweight per-IP rate limiter for public invitation token validation & acceptance
const invitationRateBuckets = new Map();
const invitationRateLimiter = (req, res, next) => {
  const ip = req.ip || req.connection?.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 30;
  const entry = invitationRateBuckets.get(ip);

  if (!entry || now > entry.resetAt) {
    invitationRateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return next();
  }
  if (entry.count >= maxAttempts) {
    const retrySec = Math.ceil((entry.resetAt - now) / 1000);
    return sendError(
      res,
      429,
      `Too many invitation attempts. Please try again in ${retrySec} seconds.`
    );
  }
  entry.count += 1;
  return next();
};
const {
  setupAdminRules,
  registerRules,
  loginRules,
  adminCreateUserRules,
  updateUserRules,
  validate
} = require('../validators/authValidator');
const { protect, authorize } = require('../middleware/authMiddleware');
const { parseProfileImageMultipart } = require('../services/imageStorageService');

// One-time Setup Endpoint
// POST /api/auth/setup-admin - Create the first and only ADMIN (allowed only when 0 admins exist)
router.post('/setup-admin', setupAdminRules, validate, setupAdmin);

// Public Authentication Endpoints
// POST /api/auth/register - Public user registration (Strictly 'sales_executive' role)
router.post('/register', registerRules, validate, register);

// POST /api/auth/login - User login
router.post('/login', loginRules, validate, login);

// GET /api/auth/accept-invitation/validate - Public token validation (no consumption)
router.get('/accept-invitation/validate', invitationRateLimiter, validateCustomerInvitation);

// POST /api/auth/accept-invitation - Public customer portal password setup via invitation token
router.post('/accept-invitation', invitationRateLimiter, acceptCustomerInvitation);

// POST /api/auth/activate-customer - Alias for customer invitation acceptance
router.post('/activate-customer', invitationRateLimiter, activateCustomerAccount);

// POST /api/auth/logout - User logout
router.post('/logout', logout);

// Protected Profile Endpoint
// GET /api/auth/profile - Get current user profile (Any authenticated role)
router.get('/profile', protect, getProfile);

// PUT /api/auth/profile/image - Upload or update own profile image (Admin, Manager, Sales Executive, Customer)
router.put('/profile/image', protect, parseProfileImageMultipart, uploadMyProfileImage);

// DELETE /api/auth/profile/image - Remove own profile image (Admin, Manager, Sales Executive, Customer)
router.delete('/profile/image', protect, removeMyProfileImage);

// GET /api/auth/profile-images/:fileId - Serve persisted profile image safely
router.get('/profile-images/:fileId', getProfileImageById);

// RBAC Protected User Management Endpoints
// POST /api/auth/users - Admin creates Manager or Sales Executive accounts (CANNOT create Admin)
router.post('/users', protect, authorize('admin'), adminCreateUserRules, validate, adminCreateUser);

// GET /api/auth/users - List users (Admin views all; Manager views non-admin accounts)
router.get('/users', protect, authorize('admin', 'manager'), getUsers);

// PUT /api/auth/users/:id - Admin updates user role or status (Cannot promote to Admin)
router.put('/users/:id', protect, authorize('admin'), updateUserRules, validate, updateUser);

module.exports = router;
