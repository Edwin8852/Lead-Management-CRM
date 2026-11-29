export const ROLES = {
  ADMIN: 'admin',
  MANAGER: 'manager',
  SALES_EXECUTIVE: 'sales_executive',
  CUSTOMER: 'customer'
};

export const ROLE_LABELS = {
  admin: 'Administrator',
  manager: 'Sales Manager',
  sales_executive: 'Sales Executive',
  customer: 'Customer'
};

export const ROLE_HOME = {
  admin: '/admin/dashboard',
  manager: '/manager/dashboard',
  sales_executive: '/sales/dashboard',
  customer: '/customer/dashboard'
};

export const ROLE_PREFIX = {
  admin: '/admin',
  manager: '/manager',
  sales_executive: '/sales',
  customer: '/customer'
};

export const getRoleDashboardPath = (role) => ROLE_HOME[role] || '/login';
export const getRolePrefix = (role) => ROLE_PREFIX[role] || '';

export const LEAD_STATUS = ['New', 'Contacted', 'Interested', 'Qualified', 'Converted', 'Lost'];

export const LEAD_PRIORITIES = ['Low', 'Medium', 'High'];

export const LEAD_SOURCES = [
  'Website',
  'Referral',
  'Social Media',
  'LinkedIn',
  'Cold Call',
  'Email Campaign',
  'Advertisement',
  'Walk-in',
  'Other'
];

export const CUSTOMER_STATUS = ['Active', 'Inactive', 'Churned'];

export const FOLLOW_UP_TYPES = ['Phone Call', 'Email', 'Meeting', 'WhatsApp', 'Other'];

export const FOLLOW_UP_STATUS = ['Pending', 'Completed', 'Cancelled'];

export const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

export const TASK_STATUSES = ['Pending', 'In Progress', 'Completed'];

export const CONTACT_REQUEST_CATEGORIES = [
  'Profile Correction',
  'Follow-up Request',
  'General Enquiry',
  'Technical Support',
  'Other'
];

export const ACTIVITY_TYPES = [
  'LEAD_CREATED',
  'LEAD_UPDATED',
  'LEAD_ASSIGNED',
  'LEAD_STATUS_CHANGED',
  'LEAD_CONVERTED',
  'LEAD_DELETED',
  'CUSTOMER_CREATED',
  'CUSTOMER_UPDATED',
  'CUSTOMER_DELETED',
  'CUSTOMER_INVITATION_SENT',
  'CUSTOMER_INVITATION_FAILED',
  'FOLLOWUP_CREATED',
  'FOLLOWUP_UPDATED',
  'FOLLOWUP_COMPLETED',
  'FOLLOWUP_DELETED',
  'TASK_CREATED',
  'TASK_ASSIGNED',
  'TASK_STATUS_CHANGED',
  'TASK_UPDATED',
  'TASK_DELETED',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_DELETED',
  'OTHER'
];

export const STATUS_BADGE_STYLES = {
  New: 'bg-sky-50 text-sky-700 border-sky-200',
  Contacted: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Interested: 'bg-amber-50 text-amber-700 border-amber-200',
  Qualified: 'bg-purple-50 text-purple-700 border-purple-200',
  Converted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Lost: 'bg-rose-50 text-rose-700 border-rose-200',
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Inactive: 'bg-slate-100 text-slate-600 border-slate-200',
  Churned: 'bg-rose-50 text-rose-700 border-rose-200',
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Overdue: 'bg-rose-50 text-rose-700 border-rose-200',
  'In Progress': 'bg-blue-50 text-blue-700 border-blue-200',
  'In Review': 'bg-blue-50 text-blue-700 border-blue-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Closed: 'bg-slate-100 text-slate-600 border-slate-200',
  Cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
  High: 'bg-rose-50 text-rose-700 border-rose-200',
  Urgent: 'bg-rose-100 text-rose-800 border-rose-300',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  Low: 'bg-slate-100 text-slate-700 border-slate-200',
  Sent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SENT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Failed: 'bg-rose-50 text-rose-700 border-rose-200',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
  Activated: 'bg-blue-50 text-blue-700 border-blue-200',
  ACCEPTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  EXPIRED: 'bg-rose-50 text-rose-700 border-rose-200',
  'Not Sent': 'bg-slate-100 text-slate-600 border-slate-200',
  NOT_SENT: 'bg-slate-100 text-slate-600 border-slate-200',
  Skipped: 'bg-slate-100 text-slate-500 border-slate-200',
  SKIPPED: 'bg-slate-100 text-slate-500 border-slate-200'
};
