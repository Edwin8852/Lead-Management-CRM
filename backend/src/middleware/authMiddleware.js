const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const { Customer } = require('../models/Customer');
const { sendError } = require('../utils/responseHandler');

/**
 * Authentication Middleware
 * Validates JWT bearer tokens and attaches the authenticated user to req.user.
 */
const protect = async (req, res, next) => {
  try {
    let token = null;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return sendError(res, 401, 'Not authorized, no token provided', [
        { field: 'authorization', message: 'Bearer token required in Authorization header' }
      ]);
    }

    const secret = process.env.JWT_SECRET || 'lead_crm_default_jwt_secret_key';

    // Verify token
    let decoded;
    try {
      decoded = jwt.verify(token, secret);
    } catch (jwtError) {
      return sendError(res, 401, 'Not authorized, token invalid or expired', [
        { field: 'token', message: jwtError.message }
      ]);
    }

    // Find authenticated account based on JWT role claim
    if (decoded.role === 'customer') {
      const customer = await Customer.findById(decoded.id);
      if (!customer) {
        return sendError(res, 401, 'Not authorized, customer account no longer exists');
      }
      if (!customer.isPortalActivated) {
        return sendError(res, 401, 'Not authorized, customer account has not been activated');
      }
      if (customer.customerStatus !== 'Active') {
        return sendError(res, 401, 'Customer account has been deactivated');
      }

      req.user = {
        _id: customer._id,
        name: customer.customerName,
        email: customer.email,
        phoneNumber: customer.phoneNumber,
        companyName: customer.companyName || '',
        address: customer.address || '',
        customerStatus: customer.customerStatus,
        isPortalActivated: customer.isPortalActivated,
        profileImage: customer.profileImage || '',
        createdAt: customer.createdAt,
        updatedAt: customer.updatedAt,
        role: 'customer',
        isActive: customer.customerStatus === 'Active'
      };
      return next();
    }

    // Find user by ID encoded in token payload
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return sendError(res, 401, 'Not authorized, user no longer exists');
    }

    if (!user.isActive) {
      return sendError(res, 401, 'Account has been deactivated');
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Role-Based Access Control (RBAC) Middleware
 * Restricts endpoint access strictly to designated roles.
 * Returns 403 Forbidden if the authenticated user lacks permission.
 *
 * @param {...string} roles Allowed roles (e.g. 'admin', 'manager')
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 401, 'Not authorized, please authenticate first');
    }

    if (!roles.includes(req.user.role)) {
      return sendError(
        res,
        403,
        `Forbidden: Role '${req.user.role}' is not authorized to access this resource`,
        [
          {
            field: 'role',
            message: `Access denied. Requires one of the following roles: ${roles.join(', ')}`
          }
        ]
      );
    }

    next();
  };
};

module.exports = {
  protect,
  authorize
};
