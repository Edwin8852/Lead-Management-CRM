import { useEffect, useState, useMemo } from 'react';
import {
  Send,
  Download,
  Search,
  Plus,
  X,
  ShieldCheck,
  FileText,
  Mail,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { toast } from 'sonner';
import userService from '../../../services/userService';
import emailReportService from '../../../services/emailReportService';
import { ROLE_LABELS, ROLES } from '../../../utils/constants';
import { extractErrorMessage } from '../../../utils/formatters';
import UserAvatar from '../../../components/common/UserAvatar';
import Spinner from '../../../components/common/Spinner';

const REPORT_TYPES = [
  'Overall CRM Report',
  'Lead Status Report',
  'Lead Source Report',
  'Sales Performance Report',
  'Lead Conversion Report',
  'Follow-up Report',
  'Overdue Follow-up Report'
];

const SCOPE_HINT = {
  admin: 'Organization-wide data',
  manager: 'Authorized team data only',
  sales_executive: 'Personal assigned data only'
};

const SendReportsPage = () => {
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);

  const [reportType, setReportType] = useState('Overall CRM Report');
  const [fileFormat, setFileFormat] = useState('PDF');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [customSubject, setCustomSubject] = useState('');
  const [customMessage, setCustomMessage] = useState('');

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState([]);

  const [extraEmailInput, setExtraEmailInput] = useState('');
  const [additionalEmails, setAdditionalEmails] = useState([]);

  const [sending, setSending] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [deliveryResults, setDeliveryResults] = useState(null);

  useEffect(() => {
    userService
      .getUsers({ isActive: 'true' })
      .then((res) => setUsers(res.data?.users || []))
      .catch((err) => toast.error(extractErrorMessage(err, 'Failed to load CRM users')))
      .finally(() => setLoadingUsers(false));
  }, []);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (userSearch.trim()) {
        const q = userSearch.trim().toLowerCase();
        return (
          u.name?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q) ||
          u.userCode?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, roleFilter, userSearch]);

  const selectedUsersList = useMemo(
    () => users.filter((u) => selectedUserIds.includes(u._id)),
    [users, selectedUserIds]
  );

  const toggleUser = (id) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddExtraEmail = () => {
    const val = extraEmailInput.trim().toLowerCase();
    if (!val) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      toast.error('Enter a valid email address');
      return;
    }
    if (!additionalEmails.includes(val)) {
      setAdditionalEmails((prev) => [...prev, val]);
    }
    setExtraEmailInput('');
  };

  const handleSendReport = async (e) => {
    e.preventDefault();
    if (selectedUserIds.length === 0 && additionalEmails.length === 0) {
      toast.error('Select at least one CRM recipient or add an authorized email address');
      return;
    }

    setSending(true);
    setDeliveryResults(null);
    try {
      const res = await emailReportService.sendReport({
        reportType,
        fileFormat,
        startDate,
        endDate,
        recipientIds: selectedUserIds,
        additionalEmails,
        customSubject: customSubject.trim(),
        customMessage: customMessage.trim()
      });
      setDeliveryResults(res.data?.results || []);
      toast.success(res.message || 'Report email(s) dispatched');
    } catch (err) {
      const errList = err.response?.data?.errors;
      if (Array.isArray(errList)) {
        setDeliveryResults(errList);
      }
      toast.error(extractErrorMessage(err, 'Failed to send report email'));
    } finally {
      setSending(false);
    }
  };

  const handleDownloadPreview = async () => {
    setDownloading(true);
    try {
      const targetUserId = selectedUserIds.length === 1 ? selectedUserIds[0] : '';
      const out = await emailReportService.downloadReport({
        reportType,
        fileFormat,
        startDate,
        endDate,
        targetUserId
      });
      toast.success(`Downloaded ${out.filename}`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to generate download'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Send Email Reports</h2>
        <p className="text-sm text-slate-500">
          Generate PDF or Excel CRM reports and email them securely with recipient-level RBAC filtering
        </p>
      </div>

      <form onSubmit={handleSendReport} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Report Options & Extra Emails */}
        <div className="lg:col-span-1 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-3 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              Report Configuration
            </h3>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Report Type</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {REPORT_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">File Format</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {['PDF', 'Excel'].map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFileFormat(fmt)}
                    className={`py-2 px-3 rounded-lg text-sm font-semibold border transition-colors ${fileFormat === fmt
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                  >
                    {fmt === 'Excel' ? 'Excel (.xlsx)' : 'PDF (.pdf)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email Subject (Optional)
              </label>
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder={`Flareminds CRM — ${reportType}`}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cover Message (Optional)
              </label>
              <textarea
                rows={3}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Add a brief note for the recipients..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="submit"
                disabled={sending}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {sending ? 'Generating & Sending...' : 'Send Report Now'}
              </button>
              <button
                type="button"
                onClick={handleDownloadPreview}
                disabled={downloading}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                {downloading
                  ? 'Preparing Download...'
                  : selectedUserIds.length === 1
                    ? 'Download Scoped Copy'
                    : 'Download Organization Copy'}
              </button>
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <p>
              <strong>RBAC Guarantee:</strong> Each selected CRM user receives an individually
              generated report filtered strictly to their own authorization level (Manager team
              scope or Sales Executive personal scope).
            </p>
          </div>
        </div>

        {/* Right: Recipient Selection + Populated Emails + Additional Emails */}
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Select CRM Recipients ({selectedUsersList.length} selected)
                </h3>
                <p className="text-xs text-slate-500">
                  Select Managers, Sales Executives, or Admin to auto-populate email addresses
                </p>
              </div>
              {selectedUserIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedUserIds([])}
                  className="text-xs text-rose-600 hover:underline self-start sm:self-auto"
                >
                  Clear Selection
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by Name, USR ID, or Email..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">All Roles</option>
                <option value={ROLES.MANAGER}>Managers</option>
                <option value={ROLES.SALES_EXECUTIVE}>Sales Executives</option>
                <option value={ROLES.ADMIN}>Administrator</option>
              </select>
            </div>

            {loadingUsers ? (
              <div className="py-10">
                <Spinner label="Loading CRM users..." />
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {filteredUsers.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">No active users match filter.</p>
                ) : (
                  filteredUsers.map((u) => {
                    const checked = selectedUserIds.includes(u._id);
                    return (
                      <label
                        key={u._id}
                        className={`flex items-center justify-between gap-3 px-4 py-3 cursor-pointer transition-colors ${checked ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                          }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUser(u._id)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <UserAvatar name={u.name} role={u.role} src={u.profileImage} size="xs" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-slate-900">{u.name}</span>
                              <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                {u.userCode}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 truncate">{u.email}</p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                            {ROLE_LABELS[u.role] || u.role}
                          </span>
                          <p className="text-[11px] text-slate-400 mt-0.5">{SCOPE_HINT[u.role]}</p>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            )}

            {/* Auto-Populated Email Addresses & Additional Email Entry */}
            <div className="pt-2 space-y-3 border-t border-slate-200">
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Populated Recipient Emails &amp; Authorized Additional Emails
              </label>

              {selectedUsersList.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {selectedUsersList.map((u) => (
                    <span
                      key={u._id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-blue-50 text-blue-800 border border-blue-200"
                    >
                      <Mail className="w-3 h-3" />
                      <span className="font-medium">{u.name}</span> ({u.email})
                      <button
                        type="button"
                        onClick={() => toggleUser(u._id)}
                        className="hover:text-rose-600"
                        aria-label={`Remove ${u.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="email"
                  value={extraEmailInput}
                  onChange={(e) => setExtraEmailInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddExtraEmail();
                    }
                  }}
                  placeholder="Optional: Add authorized additional email address..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddExtraEmail}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>

              {additionalEmails.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {additionalEmails.map((em) => (
                    <span
                      key={em}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-slate-100 text-slate-800 border border-slate-300"
                    >
                      {em}
                      <button
                        type="button"
                        onClick={() => setAdditionalEmails((prev) => prev.filter((x) => x !== em))}
                        className="hover:text-rose-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Delivery Outcome Summary */}
          {deliveryResults && deliveryResults.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Delivery Status</h3>
              <div className="divide-y divide-slate-100">
                {deliveryResults.map((r, i) => (
                  <div key={i} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {r.recipientName} ({r.recipientEmail})
                      </p>
                      <p className="text-xs text-slate-500">
                        Scope: {r.scopeSummary || '—'}
                        {r.error ? ` — ${r.error}` : ''}
                      </p>
                    </div>
                    {r.deliveryStatus === 'Sent' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Sent
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                        <AlertCircle className="w-3.5 h-3.5" /> Failed
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </form>
    </div>
  );
};

export default SendReportsPage;

