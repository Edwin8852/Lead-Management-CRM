const { body, param } = require('express-validator');
const { CUSTOMER_STATUS } = require('../models/Customer');
const { CONTACT_REQUEST_CATEGORIES } = require('../models/ContactRequest');
const { validate } = require('./leadValidator');

const collapseSpaces = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');

const CUSTOMER_NAME_REGEX = /^\p{L}+(?:[ '’-]\p{L}+)*$/u;
const COMPANY_NAME_REGEX = /^[\p{L}\p{N}][\p{L}\p{N}\s&.,'()\-/]*$/u;
const ADDRESS_REGEX = /^[\p{L}\p{N}#][\p{L}\p{N}\s.,'/#&():;\-]*$/u;
const HAS_LETTER_REGEX = /\p{L}/u;
const EMAIL_REGEX =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,63}$/;
const CONTROL_CHAR_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;

const validateCustomerName = (raw) => {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { error: 'Customer name is required', value: '' };
  }
  const normalized = collapseSpaces(raw);
  if (normalized.length < 2) {
    return { error: 'Customer name must be at least 2 characters', value: normalized };
  }
  if (normalized.length > 100) {
    return { error: 'Customer name cannot exceed 100 characters', value: normalized };
  }
  if (!CUSTOMER_NAME_REGEX.test(normalized)) {
    return {
      error: "Customer name may only contain letters, single spaces, hyphens (-), and apostrophes (')",
      value: normalized
    };
  }
  return { error: null, value: normalized };
};

const validateIndianPhoneNumber = (raw) => {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { error: 'Phone number is required', value: '' };
  }
  const trimmed = String(raw).trim();
  if (/[^+\d]/.test(trimmed) || trimmed.indexOf('+', 1) !== -1) {
    return {
      error: 'Phone number contains invalid characters. Enter 10 digits or +91XXXXXXXXXX',
      value: trimmed
    };
  }
  if (trimmed.startsWith('+')) {
    if (!trimmed.startsWith('+91')) {
      return {
        error: 'Only Indian mobile numbers (+91) are supported',
        value: trimmed
      };
    }
    const local = trimmed.slice(3);
    if (!/^\d{10}$/.test(local)) {
      return {
        error: 'Phone number must have exactly 10 digits after +91',
        value: trimmed
      };
    }
    if (!/^[6-9]/.test(local)) {
      return {
        error: 'Indian mobile number must start with 6, 7, 8, or 9 after +91',
        value: trimmed
      };
    }
    return { error: null, value: `+91${local}` };
  }

  if (!/^\d{10}$/.test(trimmed)) {
    return {
      error: 'Enter a valid 10-digit Indian mobile number or +91XXXXXXXXXX',
      value: trimmed
    };
  }
  if (!/^[6-9]/.test(trimmed)) {
    return {
      error: 'Indian mobile number must start with 6, 7, 8, or 9',
      value: trimmed
    };
  }
  return { error: null, value: `+91${trimmed}` };
};

const validateCustomerEmail = (raw) => {
  if (raw === undefined || raw === null || raw === '') {
    return { error: null, value: '' };
  }
  const str = String(raw);
  if (/\s/.test(str)) {
    return { error: 'Email address must not contain spaces', value: str };
  }
  if (str.length > 254) {
    return { error: 'Email address cannot exceed 254 characters', value: str };
  }
  const [localPart = ''] = str.split('@');
  if (str.includes('..') || localPart.startsWith('.') || localPart.endsWith('.') || !EMAIL_REGEX.test(str)) {
    return { error: 'Please provide a valid email address', value: str };
  }
  return { error: null, value: str.toLowerCase() };
};

const validateCompanyName = (raw) => {
  if (raw === undefined || raw === null || raw === '') {
    return { error: null, value: '' };
  }
  const str = String(raw);
  if (str.trim() === '') {
    return { error: 'Company name cannot contain only spaces', value: '' };
  }
  const normalized = collapseSpaces(str);
  if (normalized.length < 2) {
    return { error: 'Company name must be at least 2 characters when provided', value: normalized };
  }
  if (normalized.length > 150) {
    return { error: 'Company name cannot exceed 150 characters', value: normalized };
  }
  if (!COMPANY_NAME_REGEX.test(normalized) || !HAS_LETTER_REGEX.test(normalized)) {
    return {
      error: "Company name must include letters and may only use letters, numbers, spaces, and & . , ' - / ( )",
      value: normalized
    };
  }
  return { error: null, value: normalized };
};

const validateAddress = (raw) => {
  if (raw === undefined || raw === null || raw === '') {
    return { error: null, value: '' };
  }
  const str = String(raw);
  if (str.trim() === '') {
    return { error: 'Address cannot contain only spaces', value: '' };
  }
  const normalized = collapseSpaces(str);
  if (normalized.length < 5) {
    return { error: 'Address must be at least 5 characters when provided', value: normalized };
  }
  if (normalized.length > 500) {
    return { error: 'Address cannot exceed 500 characters', value: normalized };
  }
  if (!ADDRESS_REGEX.test(normalized) || !HAS_LETTER_REGEX.test(normalized)) {
    return {
      error: 'Please enter a valid address containing street/locality details and allowed punctuation',
      value: normalized
    };
  }
  return { error: null, value: normalized };
};

const validateNotes = (raw) => {
  if (raw === undefined || raw === null || raw === '') {
    return { error: null, value: '' };
  }
  const str = String(raw);
  if (str.trim() === '') {
    return { error: 'Notes cannot contain only spaces', value: '' };
  }
  const trimmed = str.trim();
  if (trimmed.length > 2000) {
    return { error: 'Notes cannot exceed 2000 characters', value: trimmed };
  }
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    return { error: 'Notes contain invalid control characters', value: trimmed };
  }
  return { error: null, value: trimmed };
};

const validateAndNormalizeCustomerData = (input = {}) => {
  const errors = [];
  const nameRes = validateCustomerName(input.customerName);
  if (nameRes.error) errors.push({ field: 'customerName', message: nameRes.error });

  const phoneRes = validateIndianPhoneNumber(input.phoneNumber);
  if (phoneRes.error) errors.push({ field: 'phoneNumber', message: phoneRes.error });

  const emailRes = validateCustomerEmail(input.email);
  if (emailRes.error) errors.push({ field: 'email', message: emailRes.error });

  const companyRes = validateCompanyName(input.companyName);
  if (companyRes.error) errors.push({ field: 'companyName', message: companyRes.error });

  const addressRes = validateAddress(input.address);
  if (addressRes.error) errors.push({ field: 'address', message: addressRes.error });

  const notesRes = validateNotes(input.notes);
  if (notesRes.error) errors.push({ field: 'notes', message: notesRes.error });

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      customerName: nameRes.value,
      phoneNumber: phoneRes.value,
      email: emailRes.value,
      companyName: companyRes.value,
      address: addressRes.value,
      notes: notesRes.value
    }
  };
};

const makeFieldRule = (field, validatorFn, { required = false } = {}) =>
  body(field)
    .if((val) => required || val !== undefined)
    .custom((val) => {
      const res = validatorFn(val);
      if (res.error) throw new Error(res.error);
      return true;
    })
    .customSanitizer((val) => (val === undefined ? undefined : validatorFn(val).value));

/**
 * Validation rules for creating a Customer
 */
const createCustomerRules = [
  makeFieldRule('customerName', validateCustomerName, { required: true }),
  makeFieldRule('phoneNumber', validateIndianPhoneNumber, { required: true }),
  makeFieldRule('email', validateCustomerEmail),
  makeFieldRule('companyName', validateCompanyName),
  makeFieldRule('address', validateAddress),

  body('assignedSalesExecutive')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Sales Executive ID format'),

  makeFieldRule('notes', validateNotes),

  body('customerStatus')
    .optional()
    .isIn(CUSTOMER_STATUS)
    .withMessage(`Customer status must be one of: ${CUSTOMER_STATUS.join(', ')}`)
];

/**
 * Validation rules for updating a Customer
 */
const updateCustomerRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Customer ID format'),

  makeFieldRule('customerName', validateCustomerName),
  makeFieldRule('phoneNumber', validateIndianPhoneNumber),
  makeFieldRule('email', validateCustomerEmail),
  makeFieldRule('companyName', validateCompanyName),
  makeFieldRule('address', validateAddress),

  body('assignedSalesExecutive')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid Sales Executive ID format'),

  makeFieldRule('notes', validateNotes),

  body('customerStatus')
    .optional()
    .isIn(CUSTOMER_STATUS)
    .withMessage(`Customer status must be one of: ${CUSTOMER_STATUS.join(', ')}`)
];

const customerIdRules = [
  param('id')
    .isMongoId()
    .withMessage('Invalid Customer ID format')
];

const convertBodyRules = [
  makeFieldRule('address', validateAddress),
  makeFieldRule('notes', validateNotes)
];

const convertLeadRules = [
  param('leadId')
    .isMongoId()
    .withMessage('Invalid Lead ID format'),
  ...convertBodyRules
];

const createContactRequestRules = [
  body('subject')
    .trim()
    .notEmpty()
    .withMessage('Subject is required')
    .isLength({ min: 3, max: 150 })
    .withMessage('Subject must be between 3 and 150 characters'),

  body('category')
    .trim()
    .notEmpty()
    .withMessage('Request category is required')
    .isIn(CONTACT_REQUEST_CATEGORIES)
    .withMessage(`Category must be one of: ${CONTACT_REQUEST_CATEGORIES.join(', ')}`),

  body('message')
    .trim()
    .notEmpty()
    .withMessage('Message is required')
    .isLength({ min: 10, max: 2000 })
    .withMessage('Message must be between 10 and 2000 characters')
];

module.exports = {
  validate,
  createCustomerRules,
  updateCustomerRules,
  customerIdRules,
  convertBodyRules,
  convertLeadRules,
  createContactRequestRules,
  validateCustomerName,
  validateIndianPhoneNumber,
  validateCustomerEmail,
  validateCompanyName,
  validateAddress,
  validateNotes,
  validateAndNormalizeCustomerData
};
