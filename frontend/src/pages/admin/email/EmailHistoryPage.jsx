import { useEffect, useState, useCallback } from 'react';
import { History, Search, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import emailReportService from '../../../services/emailReportService';
import { ROLE_LABELS } from '../../../utils/constants';
import { extractErrorMessage, formatDateTime } from '../../../utils/formatters';
import Spinner from '../../../components/common/Spinner';
import EmptyState from '../../../components/common/EmptyState';
import Pagination from '../../../components/common/Pagination';

const HISTORY_REPORT_TYPES = [
  'Overall CRM Report',
  'Lead Status Report',
  'Lead Source Report',
  'Sales Performance Report',
  'Lead Conversion Report',
  'Follow-up Report',
  'Overdue Follow-up Report',
  'User Invitation',
  'SMTP Test Email'
];

const EmailHistoryPage = () => {
  const [records, setRecords] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState(1);
  const [recipientFilter, setRecipientFilter] = useState('');
  const [reportType, setReportType] = useState('');
  const [deliveryStatus, setDeliveryStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (recipientFilter.trim()) params.recipient = recipientFilter.trim();
      if (reportType) params.reportType = reportType;
      if (deliveryStatus) params.deliveryStatus = deliveryStatus;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await emailReportService.getEmailHistory(params);
      setRecords(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load email history'));
    } finally {
      setLoading(false);
    }
  }, [page, recipientFilter, reportType, deliveryStatus, startDate, endDate]);

  useEffect(() => {
    const timer = setTimeout(loadHistory, 220);
    return () => clearTimeout(timer);
  }, [loadHistory]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Email History</h2>
          <p className="text-sm text-slate-500">
            Audit trail of sent reports, invitations, attachments, and delivery statuses
          </p>
        </div>
        <button
          type="button"
          onClick={loadHistory}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={recipientFilter}
            onChange={(e) => {
              setRecipientFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter recipient name/email..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={reportType}
          onChange={(e) => {
            setReportType(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Report Types</option>
          {HISTORY_REPORT_TYPES.map((rt) => (
            <option key={rt} value={rt}>
              {rt}
            </option>
          ))}
        </select>
        <select
          value={deliveryStatus}
          onChange={(e) => {
            setDeliveryStatus(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Delivery Statuses</option>
          <option value="Sent">Sent</option>
          <option value="Failed">Failed</option>
        </select>
        <input
          type="date"
          value={startDate}
          onChange={(e) => {
            setStartDate(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          title="From Date"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => {
            setEndDate(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          title="To Date"
        />
      </div>

      {loading ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Loading email logs..." />
        </div>
      ) : records.length === 0 ? (
        <EmptyState
          title="No email history records found"
          description="Sent report emails, invitations, and test emails will appear here automatically."
          icon={History}
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Recipient Name</th>
                  <th className="px-4 py-3 font-semibold">Recipient Email</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Report Type</th>
                  <th className="px-4 py-3 font-semibold">Attachment</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Sent By</th>
                  <th className="px-4 py-3 font-semibold">Sent Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((rec) => (
                  <tr key={rec._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5 font-medium text-slate-900">
                      {rec.recipientName || '—'}
                      {rec.recipientUser?.userCode && (
                        <span className="block font-mono text-[11px] text-slate-500">
                          {rec.recipientUser.userCode}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{rec.recipientEmail}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {ROLE_LABELS[rec.recipientRole] || rec.recipientRole || 'External'}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-medium text-slate-900">{rec.reportType}</span>
                      {rec.isScheduled && (
                        <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Scheduled
                        </span>
                      )}
                      {rec.errorMessage && (
                        <p className="text-[11px] text-rose-600 mt-0.5 max-w-xs truncate" title={rec.errorMessage}>
                          {rec.errorMessage}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                        {rec.attachmentType || 'None'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${rec.deliveryStatus === 'Sent'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                      >
                        {rec.deliveryStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {rec.sentBy ? rec.sentBy.name : 'System Scheduler'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(rec.sentDate || rec.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPageChange={(newPage) => setPage(newPage)} />
        </div>
      )}
    </div>
  );
};

export default EmailHistoryPage;

