export const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const toInputDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
};

/**
 * Extracts a clean, user-friendly message from standardized backend API error envelopes.
 */
export const extractErrorMessage = (error, fallback = 'An unexpected error occurred') => {
  if (!error) return fallback;
  if (error.response?.data) {
    const { message, errors } = error.response.data;
    if (Array.isArray(errors) && errors.length > 0) {
      const details = errors.map((e) => e.message).filter(Boolean).join('. ');
      if (details && message && !details.includes(message)) {
        return `${message}: ${details}`;
      }
      return details || message || fallback;
    }
    if (message) return message;
  }
  if (error.message === 'Network Error') {
    return 'Unable to connect to the server. Please verify the backend is running.';
  }
  return error.message || fallback;
};

/**
 * Generates and downloads a CSV file from an array of flat objects.
 */
export const exportToCsv = (filename, rows) => {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  const headers = Object.keys(rows[0]);
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(','))
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
};

export const isInvitationAccepted = (customer) =>
  Boolean(
    customer?.isPortalActivated ||
      customer?.invitationStatus?.status === 'ACCEPTED' ||
      customer?.invitationStatus?.status === 'Activated'
  );

export const getDisplayInvitationStatus = (customer) => {
  if (!customer) return 'Not Sent';
  if (isInvitationAccepted(customer)) return 'ACCEPTED';
  return customer.invitationStatus?.status || 'Not Sent';
};

export const getDisplayEmailDeliveryStatus = (customer) => {
  const raw = customer?.invitationStatus?.emailDeliveryStatus;
  if (raw) return raw;
  const legacy = customer?.invitationStatus?.status;
  if (legacy === 'Sent') return 'SENT';
  if (legacy === 'Failed') return 'FAILED';
  if (legacy === 'Skipped') return 'SKIPPED';
  return 'NOT_SENT';
};

export const buildInvitationModalInfo = (customer, invStatus) => ({
  customerName: customer?.customerName || '',
  email: customer?.email || '',
  invitationStatus: invStatus?.invitationStatus || 'PENDING',
  emailDeliveryStatus: invStatus?.emailDeliveryStatus || 'NOT_SENT',
  expiresAt: invStatus?.expiresAt || null,
  invitationUrl: invStatus?.invitationUrl || '',
  message: invStatus?.message || ''
});

const collapseCustomerSpaces = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');

const CUSTOMER_NAME_REGEX = /^\p{L}+(?:[ '’-]\p{L}+)*$/u;
const COMPANY_NAME_REGEX = /^[\p{L}\p{N}][\p{L}\p{N}\s&.,'()\-/]*$/u;
const ADDRESS_REGEX = /^[\p{L}\p{N}#][\p{L}\p{N}\s.,'/#&():;\-]*$/u;
const HAS_LETTER_REGEX = /\p{L}/u;
const EMAIL_REGEX =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,63}$/;
const CONTROL_CHAR_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;

export const validateCustomerNameValue = (raw) => {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { error: 'Customer name is required', value: '' };
  }
  const normalized = collapseCustomerSpaces(raw);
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

export const validateIndianPhoneValue = (raw) => {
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

export const validateCustomerEmailValue = (raw) => {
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

export const validateCompanyNameValue = (raw) => {
  if (raw === undefined || raw === null || raw === '') {
    return { error: null, value: '' };
  }
  const str = String(raw);
  if (str.trim() === '') {
    return { error: 'Company name cannot contain only spaces', value: '' };
  }
  const normalized = collapseCustomerSpaces(str);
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

export const validateAddressValue = (raw) => {
  if (raw === undefined || raw === null || raw === '') {
    return { error: null, value: '' };
  }
  const str = String(raw);
  if (str.trim() === '') {
    return { error: 'Address cannot contain only spaces', value: '' };
  }
  const normalized = collapseCustomerSpaces(str);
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

export const validateNotesValue = (raw) => {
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
