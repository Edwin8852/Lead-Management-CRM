const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const { Customer } = require('../models/Customer');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { recordActivity } = require('../utils/activityLogger');
const { sendUserInvitation } = require('../services/emailService');
const {
  ALLOWED_MIME_TYPES,
  validateUploadedImageBuffer,
  saveProfileImage,
  deleteStoredProfileImage,
  openGridFsImageStream
} = require('../services/imageStorageService');

/**
 * Generate signed JWT Token
 */
const generateToken = (userId, role) => {
  const secret = process.env.JWT_SECRET || 'lead_crm_default_jwt_secret_key';
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';
  return jwt.sign({ id: userId, role }, secret, { expiresIn });
};

/**
 * @desc    Create the First and Only ADMIN Account
 * @route   POST /api/auth/setup-admin
 * @access  Public (One-time setup only; rejected once an admin exists)
 */
const setupAdmin = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    // 1. Check if ANY user with role 'admin' already exists
    const existingAdmin = await User.findOne({ role: 'admin' });
    if (existingAdmin) {
      return sendError(
        res,
        409,
        'An administrator account already exists. The system allows only one ADMIN account.',
        [
          {
            field: 'role',
            message: 'Only one ADMIN account is permitted in the entire system.'
          }
        ]
      );
    }

    // 2. Check if this specific email is already registered
    const existingEmail = await User.findOne({ email: normalizedEmail });
    if (existingEmail) {
      return sendError(res, 409, `An account with email '${normalizedEmail}' already exists`, [
        { field: 'email', message: 'Email is already registered' }
      ]);
    }

    // 3. Create the one and only admin (Role is hardcoded on backend; ignores body role)
    // Password is automatically hashed by User model pre-save hook using bcryptjs
    const admin = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: 'admin',
      isActive: true
    });

    const token = generateToken(admin._id, admin.role);

    const adminData = {
      _id: admin._id,
      userCode: admin.userCode,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      isActive: admin.isActive,
      profileImage: admin.profileImage || '',
      createdAt: admin.createdAt
    };

    return sendSuccess(res, 201, 'First and only ADMIN account created successfully', {
      user: adminData,
      token
    });
  } catch (error) {
    // Catch database-level partial unique index violation (concurrent race conditions)
    if (error.code === 11000) {
      return sendError(
        res,
        409,
        'An administrator account already exists. The system allows only one ADMIN account.',
        [
          {
            field: 'role',
            message: 'Only one ADMIN account is permitted in the entire system.'
          }
        ]
      );
    }
    next(error);
  }
};

/**
 * @desc    Public User Registration (Strictly restricted to 'sales_executive')
 * @route   POST /api/auth/register
 * @access  Public
 */
const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    // Check if user already exists
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return sendError(res, 409, `User with email '${normalizedEmail}' already exists`, [
        { field: 'email', message: 'Email is already registered' }
      ]);
    }

    // Security Rule: Public registration is strictly locked to sales_executive
    // Elevated roles (admin / manager) can never be self-assigned publicly
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: 'sales_executive'
    });

    const token = generateToken(user._id, user.role);

    const userData = {
      _id: user._id,
      userCode: user.userCode,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      profileImage: user.profileImage || '',
      createdAt: user.createdAt
    };

    return sendSuccess(res, 201, 'User registered successfully with sales_executive role', {
      user: userData,
      token
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Login user & return JWT token
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    // Find user by email and explicitly include password field
    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user) {
      // Fallback: check activated Customer portal accounts
      const customer = await Customer.findOne({ email: normalizedEmail }).select('+portalPassword');
      if (!customer) {
        return sendError(res, 401, 'Invalid email or password', [
          { field: 'credentials', message: 'Invalid email or password' }
        ]);
      }

      if (!customer.isPortalActivated || !customer.portalPassword) {
        return sendError(
          res,
          401,
          'Your customer portal account is not activated yet. Please open your invitation link to set a password.',
          [{ field: 'credentials', message: 'Customer account not activated' }]
        );
      }

      const isCustomerMatch = await customer.matchPortalPassword(password);
      if (!isCustomerMatch) {
        return sendError(res, 401, 'Invalid email or password', [
          { field: 'credentials', message: 'Invalid email or password' }
        ]);
      }

      if (customer.customerStatus !== 'Active') {
        return sendError(
          res,
          401,
          'Your customer account is inactive. Please contact your account manager.',
          [{ field: 'credentials', message: 'Customer account inactive' }]
        );
      }

      const token = generateToken(customer._id, 'customer');
      const customerData = {
        _id: customer._id,
        name: customer.customerName,
        email: customer.email,
        phoneNumber: customer.phoneNumber,
        companyName: customer.companyName || '',
        customerStatus: customer.customerStatus,
        isPortalActivated: true,
        profileImage: customer.profileImage || '',
        role: 'customer',
        isActive: customer.customerStatus === 'Active',
        createdAt: customer.createdAt,
        updatedAt: customer.updatedAt
      };

      return sendSuccess(res, 200, 'Login successful', {
        user: customerData,
        token
      });
    }

    // Verify password
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return sendError(res, 401, 'Invalid email or password', [
        { field: 'credentials', message: 'Invalid email or password' }
      ]);
    }

    // Check if account is active
    if (!user.isActive) {
      return sendError(res, 401, 'Account has been deactivated. Please contact administrator.');
    }

    const token = generateToken(user._id, user.role);

    const userData = {
      _id: user._id,
      userCode: user.userCode,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      profileImage: user.profileImage || ''
    };

    return sendSuccess(res, 200, 'Login successful', {
      user: userData,
      token
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get currently logged-in user profile
 * @route   GET /api/auth/profile
 * @access  Private (Protected by JWT)
 */
const getProfile = async (req, res, next) => {
  try {
    return sendSuccess(res, 200, 'User profile retrieved successfully', req.user);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Admin: Create Manager or Sales Executive Account (CANNOT create Admin)
 * @route   POST /api/auth/users | POST /api/users
 * @access  Private (Admin Only)
 */
const adminCreateUser = async (req, res, next) => {
  try {
    const { name, email, phoneNumber, password, role, managerId, sendInvitation } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    // Explicit constraint: Prohibit creating another ADMIN
    if (role === 'admin') {
      return sendError(
        res,
        400,
        'Creating additional ADMIN accounts is prohibited. The system allows only one ADMIN account.',
        [
          {
            field: 'role',
            message: 'Only one ADMIN account is permitted in the entire system.'
          }
        ]
      );
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return sendError(res, 409, `User with email '${normalizedEmail}' already exists`, [
        { field: 'email', message: 'Email is already registered' }
      ]);
    }

    let resolvedManagerId = null;
    if (role === 'sales_executive' && managerId) {
      const managerDoc = await User.findById(managerId).select('role isActive');
      if (!managerDoc || managerDoc.role !== 'manager') {
        return sendError(res, 400, 'Selected reporting manager is invalid or does not have Manager role', [
          { field: 'managerId', message: 'Valid reporting manager is required' }
        ]);
      }
      resolvedManagerId = managerDoc._id;
    }

    const usingAutoPassword = !password && Boolean(sendInvitation);
    const finalPassword = password || crypto.randomBytes(9).toString('base64url');

    const newUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phoneNumber: phoneNumber ? phoneNumber.trim() : '',
      password: finalPassword,
      role, // manager or sales_executive
      managerId: resolvedManagerId,
      isActive: true
    });

    await recordActivity({
      activityType: 'USER_CREATED',
      description: `Admin created ${role} account for '${newUser.name}' (${newUser.userCode})`,
      performedBy: req.user._id,
      metadata: {
        targetUserId: newUser._id,
        targetUserCode: newUser.userCode,
        role: newUser.role,
        managerId: resolvedManagerId
      }
    });

    let invitationStatus = {
      attempted: false,
      deliveryStatus: 'Skipped',
      message: 'Created with manual password (invitation email not requested)'
    };

    if (sendInvitation !== false && (sendInvitation === true || usingAutoPassword)) {
      invitationStatus = await sendUserInvitation({
        userDoc: newUser,
        temporaryPassword: usingAutoPassword ? finalPassword : null,
        sentBy: req.user._id
      });
    }

    const userData = {
      _id: newUser._id,
      userCode: newUser.userCode,
      name: newUser.name,
      email: newUser.email,
      phoneNumber: newUser.phoneNumber,
      role: newUser.role,
      managerId: newUser.managerId,
      isActive: newUser.isActive,
      createdAt: newUser.createdAt,
      invitationStatus
    };

    return sendSuccess(res, 201, `${role.toUpperCase()} account created successfully by Admin`, userData);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    List CRM Users (Admin sees all org users; Manager strictly sees their own team)
 * @route   GET /api/auth/users | GET /api/users
 * @access  Private (Admin & Manager)
 */
const getUsers = async (req, res, next) => {
  try {
    const { role, search, isActive, managerId, scope } = req.query;
    let filter = {};

    if (req.user.role === 'manager') {
      if (role === 'admin' || (role === 'manager' && scope !== 'assignable')) {
        return sendError(res, 403, 'Forbidden: Managers cannot access Admin or other Manager accounts');
      }
      if (scope === 'assignable') {
        filter = {
          $or: [
            { _id: req.user._id },
            { role: 'sales_executive', managerId: req.user._id }
          ]
        };
      } else {
        filter = {
          role: 'sales_executive',
          managerId: req.user._id
        };
      }
    } else {
      if (role) {
        filter.role = role;
      }
      if (managerId && managerId.trim() !== '') {
        filter.managerId = managerId.trim();
      }
    }

    if (isActive !== undefined) {
      filter.isActive = isActive === 'true';
    }

    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      const searchCond = { $or: [{ name: searchRegex }, { email: searchRegex }, { userCode: searchRegex }] };
      filter = Object.keys(filter).length > 0 ? { $and: [filter, searchCond] } : searchCond;
    }

    const users = await User.find(filter)
      .select('-password')
      .populate('managerId', 'name email userCode role')
      .sort({ createdAt: -1 })
      .lean();

    return sendSuccess(res, 200, 'Users retrieved successfully', {
      count: users.length,
      users
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single User by ID
 * @route   GET /api/users/:id
 * @access  Private (Admin & Manager; Manager strictly scoped to self or own team)
 */
const getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id)
      .select('-password')
      .populate('managerId', 'name email userCode role')
      .lean();

    if (!user) {
      return sendError(res, 404, `User not found with ID: ${id}`);
    }

    if (req.user.role === 'manager') {
      const isSelf = user._id.toString() === req.user._id.toString();
      const targetManagerId = user.managerId ? (user.managerId._id || user.managerId).toString() : null;
      const isMyTeamMember =
        user.role === 'sales_executive' && targetManagerId === req.user._id.toString();

      if (!isSelf && !isMyTeamMember) {
        return sendError(res, 403, 'Forbidden: Managers can only access their own profile or authorized team members');
      }
    }

    return sendSuccess(res, 200, 'User retrieved successfully', user);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Admin: Update User (Role, Name, Manager assignment, Active status)
 * @route   PUT /api/auth/users/:id | PUT /api/users/:id
 * @access  Private (Admin Only)
 */
const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, email, phoneNumber, role, managerId, isActive } = req.body;

    const targetUser = await User.findById(id);
    if (!targetUser) {
      return sendError(res, 404, `User not found with ID: ${id}`);
    }

    // Safety check: Cannot promote any user to ADMIN
    if (role === 'admin' && targetUser.role !== 'admin') {
      return sendError(
        res,
        400,
        'Action denied: Cannot promote user to ADMIN. The system allows only one ADMIN account.',
        [
          {
            field: 'role',
            message: 'Only one ADMIN account is permitted in the entire system.'
          }
        ]
      );
    }

    // Safety check: Prevent Admin from demoting or deactivating their own account
    if (req.user._id.toString() === id) {
      if (role && role !== 'admin') {
        return sendError(res, 400, 'Action denied: Administrators cannot demote their own account');
      }
      if (isActive === false) {
        return sendError(res, 400, 'Action denied: Administrators cannot deactivate their own account');
      }
    }

    if (email && email.toLowerCase().trim() !== targetUser.email) {
      const emailExists = await User.findOne({ email: email.toLowerCase().trim() });
      if (emailExists) {
        return sendError(res, 409, `User with email '${email}' already exists`);
      }
      targetUser.email = email.toLowerCase().trim();
    }

    if (name !== undefined) targetUser.name = name.trim();
    if (phoneNumber !== undefined) targetUser.phoneNumber = phoneNumber ? phoneNumber.trim() : '';
    if (role !== undefined) targetUser.role = role;
    if (isActive !== undefined) targetUser.isActive = isActive;

    const finalRole = role !== undefined ? role : targetUser.role;
    if (finalRole !== 'sales_executive') {
      targetUser.managerId = null;
    } else if (managerId !== undefined) {
      if (!managerId) {
        targetUser.managerId = null;
      } else {
        const managerDoc = await User.findById(managerId).select('role');
        if (!managerDoc || managerDoc.role !== 'manager') {
          return sendError(res, 400, 'Selected reporting manager is invalid or does not have Manager role');
        }
        targetUser.managerId = managerDoc._id;
      }
    }

    await targetUser.save();

    await recordActivity({
      activityType: 'USER_UPDATED',
      description: `Admin updated account '${targetUser.name}' (${targetUser.email})`,
      performedBy: req.user._id,
      metadata: {
        targetUserId: targetUser._id,
        role: targetUser.role,
        managerId: targetUser.managerId,
        isActive: targetUser.isActive
      }
    });

    const updatedUser = await User.findById(id)
      .select('-password')
      .populate('managerId', 'name email userCode role');
    return sendSuccess(res, 200, 'User updated successfully by Admin', updatedUser);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Admin: Deactivate or delete non-admin User
 * @route   DELETE /api/users/:id
 * @access  Private (Admin Only)
 */
const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { deactivate } = req.query;

    const targetUser = await User.findById(id);
    if (!targetUser) {
      return sendError(res, 404, `User not found with ID: ${id}`);
    }

    if (targetUser.role === 'admin' || req.user._id.toString() === id) {
      return sendError(res, 400, 'Action denied: Cannot delete or deactivate the ADMIN account');
    }

    if (deactivate === 'true') {
      targetUser.isActive = false;
      await targetUser.save();
      return sendSuccess(res, 200, 'User deactivated successfully', {
        _id: targetUser._id,
        userCode: targetUser.userCode,
        email: targetUser.email,
        isActive: targetUser.isActive
      });
    }

    if (targetUser.role === 'manager') {
      await User.updateMany({ managerId: targetUser._id }, { $set: { managerId: null } });
    }

    await User.findByIdAndDelete(id);

    await recordActivity({
      activityType: 'USER_DELETED',
      description: `Admin permanently deleted ${targetUser.role} account '${targetUser.name}' (${targetUser.userCode || targetUser.email})`,
      performedBy: req.user._id,
      metadata: {
        deletedUserId: targetUser._id,
        userCode: targetUser.userCode || null,
        email: targetUser.email,
        role: targetUser.role
      }
    });

    return sendSuccess(res, 200, 'User deleted successfully', { deletedId: id });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Public: Validate a single-use Customer invitation token without consuming it
 * @route   GET /api/auth/accept-invitation/validate
 * @access  Public
 */
const validateCustomerInvitation = async (req, res, next) => {
  try {
    const rawToken = String(req.query?.token || req.body?.token || '').trim();
    if (!rawToken || !/^[a-fA-F0-9]{32,128}$/.test(rawToken)) {
      return sendError(res, 400, 'Invitation link is invalid or malformed');
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const customer = await Customer.findOne({ activationTokenHash: tokenHash }).select(
      '+activationTokenHash +activationTokenExpires'
    );

    if (!customer) {
      return sendError(res, 400, 'This invitation link is invalid, expired, or has already been used.');
    }

    if (customer.isPortalActivated || customer.invitationStatus?.status === 'ACCEPTED') {
      return sendError(res, 400, 'This invitation has already been accepted. Please proceed to login.');
    }

    if (!customer.activationTokenExpires || customer.activationTokenExpires <= new Date()) {
      customer.invitationStatus.status = 'EXPIRED';
      customer.activationTokenHash = '';
      customer.activationTokenExpires = null;
      await customer.save();
      return sendError(res, 400, 'This invitation link has expired. Ask your Manager to generate a new invitation link.');
    }

    return sendSuccess(res, 200, 'Invitation token is valid', {
      customerName: customer.customerName,
      email: customer.email,
      companyName: customer.companyName || '',
      expiresAt: customer.activationTokenExpires
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Public Customer Portal Activation / Password Setup via single-use token
 * @route   POST /api/auth/accept-invitation | POST /api/auth/activate-customer
 * @access  Public
 */
const acceptCustomerInvitation = async (req, res, next) => {
  try {
    const { token, password } = req.body || {};
    const rawToken = String(token || '').trim();
    if (!rawToken || !/^[a-fA-F0-9]{32,128}$/.test(rawToken)) {
      return sendError(res, 400, 'Invalid or missing invitation token', [
        { field: 'token', message: 'Valid invitation token is required' }
      ]);
    }
    if (!password || String(password).length < 6) {
      return sendError(res, 400, 'Password must be at least 6 characters long', [
        { field: 'password', message: 'Password must be at least 6 characters long' }
      ]);
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const customer = await Customer.findOne({ activationTokenHash: tokenHash }).select(
      '+activationTokenHash +activationTokenExpires +portalPassword'
    );

    if (!customer) {
      return sendError(res, 400, 'Invitation link is invalid, expired, or has already been used. Ask an administrator or manager to generate a new invitation.');
    }

    if (customer.isPortalActivated || customer.invitationStatus?.status === 'ACCEPTED') {
      return sendError(res, 400, 'This invitation has already been used. Please sign in.');
    }

    if (!customer.activationTokenExpires || customer.activationTokenExpires <= new Date()) {
      customer.invitationStatus.status = 'EXPIRED';
      customer.activationTokenHash = '';
      customer.activationTokenExpires = null;
      await customer.save();
      return sendError(res, 400, 'This invitation link has expired. Ask an administrator or manager to regenerate a new link.');
    }

    const now = new Date();
    customer.portalPassword = String(password);
    customer.isPortalActivated = true;
    customer.activationTokenHash = '';
    customer.activationTokenExpires = null;
    customer.invitationStatus = {
      status: 'ACCEPTED',
      emailDeliveryStatus: customer.invitationStatus?.emailDeliveryStatus || 'NOT_SENT',
      createdAt: customer.invitationStatus?.createdAt || customer.createdAt,
      expiresAt: null,
      acceptedAt: now,
      lastAttemptAt: customer.invitationStatus?.lastAttemptAt || null,
      lastError: ''
    };
    await customer.save();

    await recordActivity({
      activityType: 'CUSTOMER_UPDATED',
      description: `Customer '${customer.customerName}' accepted invitation and activated portal credentials`,
      customerId: customer._id,
      performedBy: null
    });

    return sendSuccess(res, 200, 'Customer account activated successfully', {
      customerName: customer.customerName,
      email: customer.email,
      isPortalActivated: customer.isPortalActivated,
      invitationStatus: 'ACCEPTED'
    });
  } catch (error) {
    next(error);
  }
};

const activateCustomerAccount = acceptCustomerInvitation;

/**
 * @desc    Upload or replace the authenticated user's (Admin, Manager, Sales Executive, or Customer) profile image
 * @route   PUT /api/auth/profile/image
 * @access  Private (Any authenticated role)
 */
const uploadMyProfileImage = async (req, res, next) => {
  try {
    const validation = validateUploadedImageBuffer(req.uploadedProfileImage);
    if (validation.error) {
      return sendError(res, 400, validation.error);
    }

    const isCustomer = req.user.role === 'customer';
    const Model = isCustomer ? Customer : User;
    const account = await Model.findById(req.user._id).select('+profileImagePublicId');
    if (!account) {
      return sendError(res, 404, 'Authenticated account record not found');
    }

    const previousPublicId = account.profileImagePublicId || '';
    const stored = await saveProfileImage({
      buffer: req.uploadedProfileImage.buffer,
      mimeType: validation.mimeType,
      originalName: req.uploadedProfileImage.originalName,
      ownerId: account._id,
      role: req.user.role
    });

    account.profileImage = stored.url;
    account.profileImagePublicId = stored.publicId;
    await account.save();

    if (previousPublicId && previousPublicId !== stored.publicId) {
      await deleteStoredProfileImage(previousPublicId);
    }

    return sendSuccess(res, 200, 'Profile image updated successfully', {
      profileImage: account.profileImage
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Remove the authenticated user's profile image and reset to default avatar
 * @route   DELETE /api/auth/profile/image
 * @access  Private (Any authenticated role)
 */
const removeMyProfileImage = async (req, res, next) => {
  try {
    const isCustomer = req.user.role === 'customer';
    const Model = isCustomer ? Customer : User;
    const account = await Model.findById(req.user._id).select('+profileImagePublicId');
    if (!account) {
      return sendError(res, 404, 'Authenticated account record not found');
    }

    const existingPublicId = account.profileImagePublicId || '';
    account.profileImage = '';
    account.profileImagePublicId = '';
    await account.save();

    if (existingPublicId) {
      await deleteStoredProfileImage(existingPublicId);
    }

    return sendSuccess(res, 200, 'Profile image removed successfully', {
      profileImage: ''
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Serve stored profile image safely by GridFS ObjectId
 * @route   GET /api/auth/profile-images/:fileId
 * @access  Public (Unguessable ObjectId image asset endpoint with strict content headers)
 */
const getProfileImageById = async (req, res, next) => {
  try {
    const { fileId } = req.params;
    const found = await openGridFsImageStream(fileId);
    if (!found) {
      return sendError(res, 404, 'Profile image not found');
    }

    const { fileDoc, stream } = found;
    const contentType = ALLOWED_MIME_TYPES.has(fileDoc.contentType)
      ? fileDoc.contentType
      : 'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    if (fileDoc.length) {
      res.setHeader('Content-Length', String(fileDoc.length));
    }
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    stream.on('error', () => {
      if (!res.headersSent) {
        return sendError(res, 500, 'Error streaming profile image');
      }
      res.end();
    });

    return stream.pipe(res);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Logout user
 * @route   POST /api/auth/logout
 * @access  Public
 */
const logout = async (req, res, next) => {
  try {
    return sendSuccess(res, 200, 'User logged out successfully');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  setupAdmin,
  register,
  login,
  getProfile,
  uploadMyProfileImage,
  removeMyProfileImage,
  getProfileImageById,
  adminCreateUser,
  getUsers,
  getUserById,
  updateUser,
  deleteUser,
  validateCustomerInvitation,
  acceptCustomerInvitation,
  activateCustomerAccount,
  logout
};
