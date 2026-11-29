const crypto = require('crypto');
const { Customer } = require('../models/Customer');
const { Lead } = require('../models/Lead');
const { FollowUp } = require('../models/FollowUp');
const { Activity } = require('../models/Activity');
const { ContactRequest } = require('../models/ContactRequest');
const { User } = require('../models/User');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const {
  getAuthorizedTeamIds,
  buildTeamRecordFilter,
  resolveAssignee,
  canAccessAssignedRecord,
  isUserInAuthorizedScope
} = require('../utils/assigneeHelper');
const { recordActivity } = require('../utils/activityLogger');
const { sendCustomerInvitation } = require('../services/emailService');
const { validateAndNormalizeCustomerData } = require('../validators/customerValidator');

const RESEND_COOLDOWN_MS = 30 * 1000;

const getConfiguredClientUrl = () => {
  const raw = String(process.env.CLIENT_URL || '').trim().replace(/\/$/, '');
  if (!raw) {
    const err = new Error('CLIENT_URL environment variable is not configured');
    err.statusCode = 500;
    throw err;
  }
  return raw;
};

/**
 * Generates a single-use SHA-256-hashed invitation token (configurable expiry, default 24h)
 * on an existing Customer, sets invitationStatus to PENDING, and attempts email delivery
 * with graceful fallback to manual link sharing when SMTP/Gmail is unavailable.
 * Never stores or logs raw tokens or passwords.
 */
const issueCustomerInvitation = async (
  customer,
  performedBy,
  { requestId = null, sendEmail = true, includeManualUrl = false } = {}
) => {
  const email = (customer?.email || '').trim().toLowerCase();
  if (!email) {
    return {
      attempted: false,
      invitationStatus: 'Not Sent',
      deliveryStatus: 'Skipped',
      emailDeliveryStatus: 'SKIPPED',
      statusCode: 200,
      invitationUrl: null,
      expiresAt: null,
      message: 'Customer created without an email address'
    };
  }

  const expiryHours = Math.max(1, Number(process.env.INVITATION_TOKEN_EXPIRY_HOURS) || 24);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + expiryHours * 60 * 60 * 1000);

  customer.activationTokenHash = tokenHash;
  customer.activationTokenExpires = expiresAt;
  customer.invitationStatus = {
    status: 'PENDING',
    emailDeliveryStatus: sendEmail ? 'NOT_SENT' : 'NOT_SENT',
    createdAt: now,
    expiresAt,
    acceptedAt: null,
    lastAttemptAt: customer.invitationStatus?.lastAttemptAt || null,
    lastError: ''
  };
  await customer.save();

  const clientBase = getConfiguredClientUrl();
  const invitationUrl = `${clientBase}/accept-invitation?token=${rawToken}`;

  if (!sendEmail) {
    return {
      attempted: false,
      invitationStatus: 'PENDING',
      deliveryStatus: 'Skipped',
      emailDeliveryStatus: 'NOT_SENT',
      statusCode: 200,
      invitationUrl: includeManualUrl ? invitationUrl : null,
      expiresAt,
      message: 'Secure invitation link generated successfully'
    };
  }

  let outcome;
  try {
    outcome = await sendCustomerInvitation({
      customerDoc: customer,
      activationUrl: invitationUrl,
      sentBy: performedBy,
      requestId,
      expiryHours
    });
  } catch (smtpErr) {
    outcome = {
      attempted: true,
      deliveryStatus: 'Failed',
      statusCode: smtpErr.statusCode || 502,
      message: smtpErr.message || 'Email service is currently unavailable'
    };
  }

  const emailDeliveryStatus =
    outcome.deliveryStatus === 'Sent' ? 'SENT' : outcome.attempted ? 'FAILED' : 'SKIPPED';

  customer.invitationStatus.status = 'PENDING';
  customer.invitationStatus.emailDeliveryStatus = emailDeliveryStatus;
  customer.invitationStatus.lastAttemptAt = new Date();
  customer.invitationStatus.lastError =
    outcome.deliveryStatus === 'Sent' ? '' : outcome.message || '';
  await customer.save();

  if (outcome.attempted) {
    await recordActivity({
      activityType: outcome.deliveryStatus === 'Sent' ? 'CUSTOMER_INVITATION_SENT' : 'CUSTOMER_INVITATION_FAILED',
      description:
        outcome.deliveryStatus === 'Sent'
          ? `Customer portal activation invitation sent to '${email}'`
          : `Customer portal invitation delivery failed for '${email}': ${outcome.message}`,
      customerId: customer._id,
      performedBy,
      metadata: {
        invitationStatus: 'PENDING',
        emailDeliveryStatus,
        recipientEmail: email
      }
    });
  }

  return {
    ...outcome,
    invitationStatus: 'PENDING',
    emailDeliveryStatus,
    expiresAt,
    invitationUrl: includeManualUrl ? invitationUrl : null
  };
};

/**
 * @desc    Create a new Customer directly
 * @route   POST /api/customers
 * @access  Private
 */
const createCustomer = async (req, res, next) => {
  try {
    const {
      customerName,
      phoneNumber,
      email,
      companyName,
      address,
      assignedSalesExecutive,
      notes,
      customerStatus
    } = req.body;

    const normalizedEmail = email ? email.toLowerCase().trim() : '';

    if (normalizedEmail) {
      const existingEmail = await Customer.findOne({ email: normalizedEmail });
      if (existingEmail) {
        return sendError(res, 409, `Customer with email '${normalizedEmail}' already exists`, [
          { field: 'email', message: 'Email must be unique' }
        ]);
      }
    }

    let assigneeId = null;
    let assigneeModel = 'User';

    if (req.user.role === 'sales_executive') {
      if (assignedSalesExecutive && assignedSalesExecutive.toString() !== req.user._id.toString()) {
        return sendError(res, 403, 'Forbidden: Sales executives cannot assign customers to other users');
      }
      assigneeId = req.user._id;
      assigneeModel = 'User';
    } else if (assignedSalesExecutive) {
      const resolved = await resolveAssignee(assignedSalesExecutive, req.user);
      if (resolved.error) {
        return sendError(res, resolved.error.statusCode, resolved.error.message, resolved.error.errors);
      }
      assigneeId = resolved.id;
      assigneeModel = resolved.model;
    }

    const customer = await Customer.create({
      customerName,
      phoneNumber,
      email: normalizedEmail,
      companyName: companyName || '',
      address: address || '',
      assignedSalesExecutive: assigneeId,
      assignedToModel: assigneeModel,
      notes: notes || '',
      customerStatus: customerStatus || 'Active',
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    await recordActivity({
      activityType: 'CUSTOMER_CREATED',
      description: `Customer '${customer.customerName}' created`,
      customerId: customer._id,
      performedBy: req.user._id,
      metadata: { customerStatus: customer.customerStatus }
    });

    const requestId = req.headers['x-request-id'] || crypto.randomUUID();
    const canShareManual = ['admin', 'manager'].includes(req.user.role);
    const invitationStatus = await issueCustomerInvitation(customer, req.user._id, {
      requestId,
      sendEmail: true,
      includeManualUrl: canShareManual
    });

    const populated = await Customer.findById(customer._id)
      .populate('assignedSalesExecutive', 'name email role designation isActive')
      .lean();

    const responseMessage =
      invitationStatus.attempted && invitationStatus.deliveryStatus === 'Sent'
        ? 'Customer created and activation invitation sent successfully'
        : invitationStatus.attempted && invitationStatus.deliveryStatus === 'Failed'
          ? 'Customer created, but invitation email failed. Share the generated invitation link manually.'
          : 'Customer created successfully';

    return sendSuccess(res, 201, responseMessage, {
      ...populated,
      invitationStatus
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all Customers with pagination, search, filter, and RBAC scoping
 * @route   GET /api/customers
 * @access  Private
 */
const getCustomers = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const { search, status, customerStatus, executive, assignedSalesExecutive, sortBy = 'createdAt', sort = 'desc' } =
      req.query;

    const filterParts = [];

    if (req.user.role === 'sales_executive') {
      const targetExecutive = executive || assignedSalesExecutive;
      if (targetExecutive && targetExecutive.trim() !== req.user._id.toString()) {
        return sendError(res, 403, 'Forbidden: Sales executives can only view their own customers');
      }
      filterParts.push({ assignedSalesExecutive: req.user._id });
    } else if (req.user.role === 'manager') {
      const teamIds = await getAuthorizedTeamIds(req.user);
      filterParts.push(buildTeamRecordFilter(teamIds));

      const targetExecutive = executive || assignedSalesExecutive;
      if (targetExecutive && targetExecutive.trim() !== '') {
        const allowed = await isUserInAuthorizedScope(req.user, targetExecutive.trim(), teamIds);
        if (!allowed) {
          return sendError(res, 403, 'Forbidden: Requested executive is outside your authorized team');
        }
        filterParts.push({ assignedSalesExecutive: targetExecutive.trim() });
      }
    } else {
      const targetExecutive = executive || assignedSalesExecutive;
      if (targetExecutive && targetExecutive.trim() !== '') {
        filterParts.push({ assignedSalesExecutive: targetExecutive.trim() });
      }
    }

    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      filterParts.push({
        $or: [
          { customerName: searchRegex },
          { companyName: searchRegex },
          { email: searchRegex },
          { phoneNumber: searchRegex }
        ]
      });
    }

    const targetStatus = status || customerStatus;
    if (targetStatus && targetStatus.trim() !== '') {
      filterParts.push({ customerStatus: targetStatus.trim() });
    }

    const filter = filterParts.length === 0 ? {} : filterParts.length === 1 ? filterParts[0] : { $and: filterParts };

    const sortOrder = sort.toLowerCase() === 'asc' ? 1 : -1;
    const allowedSortFields = ['createdAt', 'updatedAt', 'customerName'];
    const selectedSortField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    const sortOptions = { [selectedSortField]: sortOrder };

    const [customers, totalCount] = await Promise.all([
      Customer.find(filter)
        .populate('assignedSalesExecutive', 'name email role designation isActive')
        .populate('sourceLead', 'customerName leadSource leadStatus')
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .lean(),
      Customer.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalCount / limit) || 1;

    return sendSuccess(res, 200, 'Customers retrieved successfully', customers, {
      totalRecords: totalCount,
      currentPage: page,
      totalPages,
      limit,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single Customer by ID
 * @route   GET /api/customers/:id
 * @access  Private
 */
const getCustomerById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const customer = await Customer.findById(id)
      .populate('assignedSalesExecutive', 'name email role designation isActive')
      .populate('sourceLead', 'customerName leadSource leadStatus createdAt')
      .lean();

    if (!customer) {
      return sendError(res, 404, `Customer not found with ID: ${id}`);
    }

    if (!(await canAccessAssignedRecord(req.user, customer))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to access this customer');
    }

    const followUpFilter = customer.sourceLead
      ? { $or: [{ customerId: id }, { leadId: customer.sourceLead._id }] }
      : { customerId: id };

    const followUpHistory = await FollowUp.find(followUpFilter)
      .sort({ followUpDate: -1, createdAt: -1 })
      .lean();

    return sendSuccess(res, 200, 'Customer details retrieved successfully', {
      ...customer,
      followUpHistory,
      totalFollowUps: followUpHistory.length
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a Customer
 * @route   PUT /api/customers/:id
 * @access  Private
 */
const updateCustomer = async (req, res, next) => {
  try {
    if (req.user.role === 'sales_executive') {
      return sendError(
        res,
        403,
        'Forbidden: Sales executives are only permitted to create and view customer profiles'
      );
    }

    const { id } = req.params;
    const {
      customerName,
      phoneNumber,
      email,
      companyName,
      address,
      assignedSalesExecutive,
      notes,
      customerStatus
    } = req.body;

    const customer = await Customer.findById(id);
    if (!customer) {
      return sendError(res, 404, `Customer not found with ID: ${id}`);
    }

    if (!(await canAccessAssignedRecord(req.user, customer))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to update this customer');
    }

    if (email !== undefined) {
      const normalizedEmail = email ? email.toLowerCase().trim() : '';
      if (normalizedEmail && normalizedEmail !== customer.email) {
        const emailExists = await Customer.findOne({ email: normalizedEmail });
        if (emailExists) {
          return sendError(res, 409, `Customer with email '${normalizedEmail}' already exists`);
        }
      }
      customer.email = normalizedEmail;
    }

    if (assignedSalesExecutive !== undefined) {
      const prevAssignee = customer.assignedSalesExecutive ? customer.assignedSalesExecutive.toString() : null;
      if (req.user.role === 'sales_executive') {
        const requestedId = assignedSalesExecutive ? assignedSalesExecutive.toString() : null;
        if (requestedId !== prevAssignee) {
          return sendError(res, 403, 'Forbidden: Sales executives cannot reassign customers');
        }
      } else if (assignedSalesExecutive === null || assignedSalesExecutive === '') {
        customer.assignedSalesExecutive = null;
        customer.assignedToModel = 'User';
      } else {
        const resolved = await resolveAssignee(assignedSalesExecutive, req.user);
        if (resolved.error) {
          return sendError(res, resolved.error.statusCode, resolved.error.message, resolved.error.errors);
        }
        customer.assignedSalesExecutive = resolved.id;
        customer.assignedToModel = resolved.model;
      }
    }

    if (customerName !== undefined) customer.customerName = customerName;
    if (phoneNumber !== undefined) customer.phoneNumber = phoneNumber;
    if (companyName !== undefined) customer.companyName = companyName;
    if (address !== undefined) customer.address = address;
    if (notes !== undefined) customer.notes = notes;
    if (customerStatus !== undefined) customer.customerStatus = customerStatus;
    customer.updatedBy = req.user._id;

    const updated = await customer.save();

    await recordActivity({
      activityType: 'CUSTOMER_UPDATED',
      description: `Customer '${customer.customerName}' updated`,
      customerId: customer._id,
      performedBy: req.user._id
    });

    const populated = await Customer.findById(updated._id).populate(
      'assignedSalesExecutive',
      'name email role designation isActive'
    );

    return sendSuccess(res, 200, 'Customer updated successfully', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a Customer
 * @route   DELETE /api/customers/:id
 * @access  Private (Admin & Manager Only)
 */
const deleteCustomer = async (req, res, next) => {
  try {
    if (req.user.role === 'sales_executive') {
      return sendError(
        res,
        403,
        'Forbidden: Sales executives are not permitted to delete customer profiles'
      );
    }

    const { id } = req.params;
    const customer = await Customer.findById(id);
    if (!customer) {
      return sendError(res, 404, `Customer not found with ID: ${id}`);
    }

    if (!(await canAccessAssignedRecord(req.user, customer))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to delete this customer');
    }

    await Customer.findByIdAndDelete(id);

    await recordActivity({
      activityType: 'CUSTOMER_DELETED',
      description: `Customer '${customer.customerName}' deleted`,
      performedBy: req.user._id,
      metadata: { deletedCustomerId: id }
    });

    return sendSuccess(res, 200, 'Customer deleted successfully', { deletedCustomerId: id });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Convert a Lead into a Customer atomically (with compensating rollback)
 * @route   POST /api/customers/convert/:leadId | POST /api/leads/:leadId/convert
 * @access  Private
 */
const convertLeadToCustomer = async (req, res, next) => {
  let createdCustomer = null;

  try {
    const leadId = req.params.leadId || req.params.id;
    const { address, notes } = req.body || {};

    const lead = await Lead.findById(leadId);
    if (!lead) {
      return sendError(res, 404, `Lead not found with ID: ${leadId}`);
    }

    if (!(await canAccessAssignedRecord(req.user, lead))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to convert this lead');
    }

    if (lead.leadStatus === 'Lost') {
      return sendError(res, 400, 'Cannot convert a Lost lead into a customer');
    }

    if (lead.leadStatus === 'Converted') {
      return sendError(res, 409, 'Lead has already been converted into a customer');
    }

    const existingConversion = await Customer.findOne({ sourceLead: lead._id });
    if (existingConversion) {
      return sendError(res, 409, 'Lead has already been converted into a customer', [
        { field: 'sourceLead', message: 'Duplicate lead conversion is not allowed' }
      ]);
    }

    if (lead.email) {
      const duplicateEmail = await Customer.findOne({ email: lead.email.toLowerCase().trim() });
      if (duplicateEmail) {
        return sendError(
          res,
          409,
          `A customer with email '${lead.email}' already exists`,
          [{ field: 'email', message: 'Customer email already exists' }]
        );
      }
    }

    const conversionValidation = validateAndNormalizeCustomerData({
      customerName: lead.customerName,
      phoneNumber: lead.phoneNumber,
      email: lead.email || '',
      companyName: lead.companyName || '',
      address: address || '',
      notes: notes !== undefined ? notes : lead.notes || ''
    });

    if (!conversionValidation.isValid) {
      return sendError(
        res,
        400,
        'Cannot convert lead: please correct invalid customer fields on this lead or conversion form',
        conversionValidation.errors
      );
    }

    const normalizedData = conversionValidation.data;

    // Step 1: Create Customer (protected by unique_source_lead_conversion partial unique index)
    createdCustomer = await Customer.create({
      customerName: normalizedData.customerName,
      phoneNumber: normalizedData.phoneNumber,
      email: normalizedData.email,
      companyName: normalizedData.companyName,
      address: normalizedData.address,
      sourceLead: lead._id,
      assignedSalesExecutive: lead.assignedSalesExecutive || req.user._id,
      assignedToModel: lead.assignedSalesExecutive ? lead.assignedToModel || 'User' : 'User',
      notes: normalizedData.notes,
      customerStatus: 'Active',
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    // Step 2: Update Lead status to Converted (with compensating rollback on failure)
    try {
      const previousStatus = lead.leadStatus;
      lead.leadStatus = 'Converted';
      lead.updatedBy = req.user._id;
      await lead.save();

      // Link any existing lead follow-ups to the new customer record as well
      await FollowUp.updateMany(
        { leadId: lead._id, customerId: null },
        { $set: { customerId: createdCustomer._id } }
      );

      await recordActivity({
        activityType: 'LEAD_CONVERTED',
        description: `Lead '${lead.customerName}' converted from '${previousStatus}' into Customer`,
        leadId: lead._id,
        customerId: createdCustomer._id,
        performedBy: req.user._id,
        metadata: { previousStatus, customerId: createdCustomer._id }
      });
    } catch (updateErr) {
      // Compensating rollback so partial state never remains
      if (createdCustomer && createdCustomer._id) {
        await Customer.findByIdAndDelete(createdCustomer._id);
      }
      throw updateErr;
    }

    const requestId = req.headers['x-request-id'] || crypto.randomUUID();
    const canShareManual = ['admin', 'manager'].includes(req.user.role);
    const invitationStatus = await issueCustomerInvitation(createdCustomer, req.user._id, {
      requestId,
      sendEmail: true,
      includeManualUrl: canShareManual
    });

    const populatedCustomer = await Customer.findById(createdCustomer._id)
      .populate('assignedSalesExecutive', 'name email role designation isActive')
      .populate('sourceLead', 'customerName leadSource leadStatus')
      .lean();

    const convertMsg =
      invitationStatus.attempted && invitationStatus.deliveryStatus === 'Sent'
        ? 'Lead converted to customer and activation invitation sent successfully'
        : invitationStatus.attempted && invitationStatus.deliveryStatus === 'Failed'
          ? 'Lead converted to customer, but invitation email failed. Share the generated invitation link manually.'
          : 'Lead converted to customer successfully';

    return sendSuccess(res, 201, convertMsg, {
      customer: {
        ...populatedCustomer,
        invitationStatus
      },
      lead: {
        _id: lead._id,
        customerName: lead.customerName,
        leadStatus: lead.leadStatus
      },
      invitationStatus
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern && error.keyPattern.sourceLead) {
      return sendError(res, 409, 'Lead has already been converted into a customer');
    }
    next(error);
  }
};

/**
 * @desc    Admin / Manager: Resend customer account activation invitation (with cooldown + manual link fallback)
 * @route   POST /api/customers/:id/resend-invitation
 * @access  Private (Admin & Manager Only)
 */
const resendCustomerInvitation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const customer = await Customer.findById(id);
    if (!customer) {
      return sendError(res, 404, `Customer not found with ID: ${id}`);
    }

    if (!(await canAccessAssignedRecord(req.user, customer))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to manage this customer');
    }

    if (customer.isPortalActivated || customer.invitationStatus?.status === 'ACCEPTED') {
      return sendError(res, 400, 'Customer account has already been activated');
    }

    if (!customer.email || !customer.email.trim()) {
      return sendError(res, 400, 'Customer does not have an email address. Add an email first before sending an invitation.');
    }

    const lastAttempt = customer.invitationStatus?.lastAttemptAt
      ? new Date(customer.invitationStatus.lastAttemptAt).getTime()
      : 0;
    const elapsed = Date.now() - lastAttempt;
    if (lastAttempt && elapsed < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      return sendError(
        res,
        429,
        `Please wait ${waitSec}s before resending an email to this customer. You can use Regenerate Link immediately instead.`
      );
    }

    const requestId = req.headers['x-request-id'] || crypto.randomUUID();
    const invitationStatus = await issueCustomerInvitation(customer, req.user._id, {
      requestId,
      sendEmail: true,
      includeManualUrl: true
    });

    const updated = await Customer.findById(customer._id)
      .populate('assignedSalesExecutive', 'name email role designation isActive')
      .lean();

    if (invitationStatus.deliveryStatus === 'Failed') {
      return sendSuccess(
        res,
        200,
        `Email delivery failed (${invitationStatus.message}). A secure manual invitation link has been generated.`,
        {
          customer: updated,
          invitationStatus
        }
      );
    }

    return sendSuccess(res, 200, `Activation invitation sent to ${customer.email}`, {
      customer: updated,
      invitationStatus
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Admin / Manager: Regenerate secure manual invitation link offline (without SMTP dependency)
 * @route   POST /api/customers/:id/regenerate-invitation
 * @access  Private (Admin & Manager Only)
 */
const regenerateCustomerInvitation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const customer = await Customer.findById(id);
    if (!customer) {
      return sendError(res, 404, `Customer not found with ID: ${id}`);
    }

    if (!(await canAccessAssignedRecord(req.user, customer))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to manage this customer');
    }

    if (customer.isPortalActivated || customer.invitationStatus?.status === 'ACCEPTED') {
      return sendError(res, 400, 'Customer account has already been activated');
    }

    if (!customer.email || !customer.email.trim()) {
      return sendError(res, 400, 'Customer does not have an email address. Add an email first to generate an invitation link.');
    }

    const requestId = req.headers['x-request-id'] || crypto.randomUUID();
    const invitationStatus = await issueCustomerInvitation(customer, req.user._id, {
      requestId,
      sendEmail: false,
      includeManualUrl: true
    });

    const updated = await Customer.findById(customer._id)
      .populate('assignedSalesExecutive', 'name email role designation isActive')
      .lean();

    return sendSuccess(res, 200, 'Manual invitation link regenerated successfully', {
      customer: updated,
      invitationStatus
    });
  } catch (error) {
    next(error);
  }
};

const CUSTOMER_VISIBLE_ACTIVITY_LABELS = {
  CUSTOMER_CREATED: 'Customer account created',
  CUSTOMER_UPDATED: 'Customer contact details updated',
  LEAD_CONVERTED: 'Customer account activated in CRM',
  FOLLOWUP_CREATED: 'Follow-up scheduled with representative',
  FOLLOWUP_UPDATED: 'Follow-up schedule updated',
  FOLLOWUP_COMPLETED: 'Scheduled follow-up completed'
};

const getCustomerFollowUpFilter = (customer) =>
  customer.sourceLead
    ? { $or: [{ customerId: customer._id }, { leadId: customer.sourceLead }] }
    : { customerId: customer._id };

const mapRepresentativeContacts = (customer, repManagerDoc = null) => {
  const rep = customer?.assignedSalesExecutive || null;
  const accountManager = rep
    ? {
        name: rep.name || '',
        email: rep.email || '',
        phoneNumber: rep.phoneNumber || '',
        role: rep.role || 'sales_executive',
        designation: rep.designation || ''
      }
    : null;

  const repManager = repManagerDoc
    ? {
        name: repManagerDoc.name || '',
        email: repManagerDoc.email || '',
        phoneNumber: repManagerDoc.phoneNumber || '',
        role: repManagerDoc.role || 'manager'
      }
    : null;

  return { accountManager, manager: repManager };
};

const formatCustomerPortalProfile = (customer, repManagerDoc = null) => {
  const { accountManager, manager } = mapRepresentativeContacts(customer, repManagerDoc);
  return {
    _id: customer._id,
    customerName: customer.customerName,
    email: customer.email,
    phoneNumber: customer.phoneNumber,
    companyName: customer.companyName || '',
    address: customer.address || '',
    customerStatus: customer.customerStatus,
    isPortalActivated: Boolean(customer.isPortalActivated),
    activationStatus: customer.isPortalActivated ? 'Activated' : 'Pending',
    profileImage: customer.profileImage || '',
    acceptedAt: customer.invitationStatus?.acceptedAt || null,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
    accountManager,
    manager
  };
};

const mapCustomerSafeFollowUp = (fu, now = new Date()) => {
  const rep = fu.assignedSalesExecutive || null;
  const isOverdue = fu.followUpStatus === 'Pending' && new Date(fu.followUpDate) < now;
  const displayStatus = isOverdue ? 'Overdue' : fu.followUpStatus;

  let description = `Scheduled ${String(fu.followUpType || 'follow-up').toLowerCase()} with your representative.`;
  if (fu.followUpStatus === 'Completed') {
    description = fu.outcome ? `Outcome: ${fu.outcome}` : 'Interaction completed.';
  } else if (fu.followUpStatus === 'Cancelled') {
    description = 'This scheduled follow-up was cancelled.';
  }

  return {
    _id: fu._id,
    title: rep?.name ? `${fu.followUpType} with ${rep.name}` : `${fu.followUpType} Follow-up`,
    description,
    assignedRepresentative: rep
      ? {
          name: rep.name || '',
          email: rep.email || '',
          role: rep.role || 'sales_executive',
          designation: rep.designation || ''
        }
      : null,
    followUpDate: fu.followUpDate,
    followUpTime: fu.followUpTime || '',
    followUpType: fu.followUpType,
    followUpStatus: fu.followUpStatus,
    isOverdue,
    status: displayStatus
  };
};

const fetchCustomerForPortal = async (customerId) => {
  const customer = await Customer.findById(customerId)
    .populate('assignedSalesExecutive', 'name email phoneNumber role designation managerId')
    .lean();

  if (!customer) return { customer: null, repManagerDoc: null };

  let repManagerDoc = null;
  const managerId = customer.assignedSalesExecutive?.managerId;
  if (managerId) {
    repManagerDoc = await User.findById(managerId)
      .select('name email phoneNumber role')
      .lean();
  }

  return { customer, repManagerDoc };
};

/**
 * @desc    Customer Portal: Get authenticated customer's own profile & representative info
 * @route   GET /api/customers/portal/me
 * @access  Private (Customer Only)
 */
const getCustomerPortalProfile = async (req, res, next) => {
  try {
    if (!req.user || req.user.role !== 'customer') {
      return sendError(res, 403, 'Forbidden: Only customer accounts can access the customer portal');
    }

    const { customer, repManagerDoc } = await fetchCustomerForPortal(req.user._id);
    if (!customer) {
      return sendError(res, 404, 'Customer profile not found');
    }

    const followUpsRaw = await FollowUp.find(getCustomerFollowUpFilter(customer))
      .populate('assignedSalesExecutive', 'name email role designation')
      .select('followUpType followUpStatus followUpDate followUpTime outcome assignedSalesExecutive')
      .sort({ followUpDate: -1, createdAt: -1 })
      .limit(10)
      .lean();

    const now = new Date();
    return sendSuccess(res, 200, 'Customer portal profile retrieved successfully', {
      customer: formatCustomerPortalProfile(customer, repManagerDoc),
      followUps: followUpsRaw.map((fu) => mapCustomerSafeFollowUp(fu, now))
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Customer Portal: Get authenticated customer's dashboard summary & recent visible activity
 * @route   GET /api/customers/portal/dashboard
 * @access  Private (Customer Only)
 */
const getCustomerPortalDashboard = async (req, res, next) => {
  try {
    if (!req.user || req.user.role !== 'customer') {
      return sendError(res, 403, 'Forbidden: Only customer accounts can access the customer portal');
    }

    const { customer, repManagerDoc } = await fetchCustomerForPortal(req.user._id);
    if (!customer) {
      return sendError(res, 404, 'Customer profile not found');
    }

    const now = new Date();
    const followUpFilter = getCustomerFollowUpFilter(customer);
    const visibleTypes = Object.keys(CUSTOMER_VISIBLE_ACTIVITY_LABELS);

    const activityFilter = customer.sourceLead
      ? {
          activityType: { $in: visibleTypes },
          $or: [{ customerId: customer._id }, { leadId: customer.sourceLead }]
        }
      : {
          activityType: { $in: visibleTypes },
          customerId: customer._id
        };

    const [followUpsRaw, activitiesRaw] = await Promise.all([
      FollowUp.find(followUpFilter)
        .populate('assignedSalesExecutive', 'name email role designation')
        .select('followUpType followUpStatus followUpDate followUpTime outcome assignedSalesExecutive')
        .sort({ followUpDate: -1, createdAt: -1 })
        .lean(),
      Activity.find(activityFilter)
        .select('activityType createdAt')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean()
    ]);

    const mappedFollowUps = followUpsRaw.map((fu) => mapCustomerSafeFollowUp(fu, now));
    const stats = mappedFollowUps.reduce(
      (acc, fu) => {
        acc.totalFollowUps += 1;
        if (fu.followUpStatus === 'Completed') {
          acc.completedFollowUps += 1;
        } else if (fu.followUpStatus === 'Pending') {
          if (fu.isOverdue) {
            acc.overdueFollowUps += 1;
          } else {
            acc.upcomingFollowUps += 1;
          }
        }
        return acc;
      },
      {
        totalFollowUps: 0,
        upcomingFollowUps: 0,
        completedFollowUps: 0,
        overdueFollowUps: 0
      }
    );

    const recentActivities = activitiesRaw.map((act) => ({
      _id: act._id,
      activityType: act.activityType,
      title: CUSTOMER_VISIBLE_ACTIVITY_LABELS[act.activityType] || 'Account update',
      createdAt: act.createdAt
    }));

    return sendSuccess(res, 200, 'Customer dashboard retrieved successfully', {
      customer: formatCustomerPortalProfile(customer, repManagerDoc),
      stats,
      recentFollowUps: mappedFollowUps.slice(0, 5),
      recentActivities
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Customer Portal: List authenticated customer's read-only follow-ups
 * @route   GET /api/customers/portal/follow-ups
 * @access  Private (Customer Only)
 */
const getCustomerPortalFollowUps = async (req, res, next) => {
  try {
    if (!req.user || req.user.role !== 'customer') {
      return sendError(res, 403, 'Forbidden: Only customer accounts can access customer follow-ups');
    }

    const customer = await Customer.findById(req.user._id).select('_id sourceLead').lean();
    if (!customer) {
      return sendError(res, 404, 'Customer profile not found');
    }

    const now = new Date();
    const filterKey = String(req.query.status || 'all').toLowerCase().trim();

    const followUpsRaw = await FollowUp.find(getCustomerFollowUpFilter(customer))
      .populate('assignedSalesExecutive', 'name email role designation')
      .select('followUpType followUpStatus followUpDate followUpTime outcome assignedSalesExecutive')
      .sort({ followUpDate: -1, createdAt: -1 })
      .lean();

    const allFollowUps = followUpsRaw.map((fu) => mapCustomerSafeFollowUp(fu, now));

    const summary = allFollowUps.reduce(
      (acc, fu) => {
        acc.total += 1;
        if (fu.followUpStatus === 'Completed') acc.completed += 1;
        else if (fu.followUpStatus === 'Pending') {
          if (fu.isOverdue) acc.overdue += 1;
          else acc.upcoming += 1;
        }
        return acc;
      },
      { total: 0, upcoming: 0, completed: 0, overdue: 0 }
    );

    const filtered = allFollowUps.filter((fu) => {
      if (filterKey === 'upcoming') return fu.followUpStatus === 'Pending' && !fu.isOverdue;
      if (filterKey === 'completed') return fu.followUpStatus === 'Completed';
      if (filterKey === 'overdue') return fu.isOverdue;
      return true;
    });

    return sendSuccess(res, 200, 'Customer follow-ups retrieved successfully', {
      followUps: filtered,
      summary
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Customer Portal: Submit a contact/support request for the authenticated customer
 * @route   POST /api/customers/portal/contact-requests
 * @access  Private (Customer Only)
 */
const createCustomerContactRequest = async (req, res, next) => {
  try {
    if (!req.user || req.user.role !== 'customer') {
      return sendError(res, 403, 'Forbidden: Only customer accounts can submit contact requests');
    }

    const customer = await Customer.findById(req.user._id)
      .select('_id assignedSalesExecutive assignedToModel')
      .lean();
    if (!customer) {
      return sendError(res, 404, 'Customer profile not found');
    }

    const { subject, category, message } = req.body;
    const created = await ContactRequest.create({
      customerId: customer._id,
      assignedRepresentativeId: customer.assignedSalesExecutive || null,
      assignedToModel: customer.assignedToModel || 'User',
      subject: String(subject).trim(),
      category,
      message: String(message).trim(),
      status: 'Pending'
    });

    return sendSuccess(res, 201, 'Your request has been submitted successfully', {
      _id: created._id,
      subject: created.subject,
      category: created.category,
      message: created.message,
      status: created.status,
      createdAt: created.createdAt
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Customer Portal: List contact requests submitted by the authenticated customer
 * @route   GET /api/customers/portal/contact-requests
 * @access  Private (Customer Only)
 */
const getCustomerContactRequests = async (req, res, next) => {
  try {
    if (!req.user || req.user.role !== 'customer') {
      return sendError(res, 403, 'Forbidden: Only customer accounts can view their contact requests');
    }

    const requests = await ContactRequest.find({ customerId: req.user._id })
      .select('_id subject category message status createdAt updatedAt')
      .sort({ createdAt: -1 })
      .lean();

    return sendSuccess(res, 200, 'Contact requests retrieved successfully', {
      requests
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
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
};
