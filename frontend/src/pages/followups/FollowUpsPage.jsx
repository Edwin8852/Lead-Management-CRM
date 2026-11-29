import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Eye, Edit2, CheckCircle, Trash2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import followUpService from '../../services/followUpService';
import leadService from '../../services/leadService';
import customerService from '../../services/customerService';
import userService from '../../services/userService';
import { useAuth } from '../../context/AuthContext';
import { FOLLOW_UP_STATUS, ROLES, getRolePrefix } from '../../utils/constants';
import { extractErrorMessage, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import FollowUpFormModal from '../../components/forms/FollowUpFormModal';

const FollowUpsPage = () => {
  const { user } = useAuth();
  const canManageTeam = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;
  const rolePrefix = getRolePrefix(user?.role);

  const [followUps, setFollowUps] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  const [leads, setLeads] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [assignees, setAssignees] = useState([]);

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingFollowUp, setEditingFollowUp] = useState(null);
  const [completeTarget, setCompleteTarget] = useState(null);
  const [outcomeText, setOutcomeText] = useState('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    leadService.getLeads({ limit: 100 }).then((r) => setLeads(r.data || [])).catch(() => { });
    customerService.getCustomers({ limit: 100 }).then((r) => setCustomers(r.data || [])).catch(() => { });
    if (canManageTeam) {
      const params =
        user?.role === ROLES.MANAGER
          ? { scope: 'assignable', isActive: 'true' }
          : { isActive: 'true' };
      userService
        .getUsers(params)
        .then((r) =>
          setAssignees(
            (r.data?.users || []).filter((u) => ['manager', 'sales_executive'].includes(u.role))
          )
        )
        .catch(() => { });
    }
  }, [canManageTeam, user?.role]);

  const loadFollowUps = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 10 };
      if (overdueOnly) {
        params.overdue = 'true';
      } else {
        if (statusFilter) params.status = statusFilter;
        if (dateFilter) params.date = dateFilter;
      }

      const res = await followUpService.getFollowUps(params);
      setFollowUps(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load follow-ups'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, dateFilter, overdueOnly]);

  useEffect(() => {
    loadFollowUps();
  }, [loadFollowUps]);

  const handleCompleteSubmit = async (e) => {
    e.preventDefault();
    if (!completeTarget) return;
    setActionLoading(true);
    try {
      await followUpService.completeFollowUp(completeTarget._id, {
        outcome: outcomeText,
        nextFollowUpDate: nextFollowUpDate || null
      });
      toast.success('Follow-up marked as completed');
      setCompleteTarget(null);
      setOutcomeText('');
      setNextFollowUpDate('');
      loadFollowUps();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to complete follow-up'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    try {
      await followUpService.deleteFollowUp(deleteTarget._id);
      toast.success('Follow-up deleted');
      setDeleteTarget(null);
      loadFollowUps();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete follow-up'));
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Follow-ups & Scheduling</h2>
          <p className="text-sm text-slate-500">
            Schedule calls and meetings, monitor overdue items, and log outcomes
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingFollowUp(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Schedule Follow-up
        </button>
      </div>

      {/* Filters & Overdue Tab */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setOverdueOnly(false);
              setPage(1);
            }}
            className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${!overdueOnly
              ? 'bg-blue-600 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
          >
            All Follow-ups
          </button>
          <button
            type="button"
            onClick={() => {
              setOverdueOnly(true);
              setStatusFilter('');
              setDateFilter('');
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${overdueOnly
              ? 'bg-rose-600 text-white'
              : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
          >
            <AlertTriangle className="w-4 h-4" />
            Overdue Only
          </button>
        </div>

        {!overdueOnly && (
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Statuses</option>
              {FOLLOW_UP_STATUS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-xs text-slate-500 hover:text-slate-800 underline"
              >
                Clear date
              </button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Loading follow-ups..." />
        </div>
      ) : followUps.length === 0 ? (
        <EmptyState
          title={overdueOnly ? 'No overdue follow-ups' : 'No follow-ups found'}
          description={
            overdueOnly
              ? 'All pending follow-ups are currently on schedule.'
              : 'Schedule a follow-up to stay on top of customer conversations.'
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Date & Time</th>
                  <th className="px-4 py-3 font-semibold">Notes</th>
                  <th className="px-4 py-3 font-semibold">Owner</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {followUps.map((fu) => (
                  <tr
                    key={fu._id}
                    className={`hover:bg-slate-50 ${fu.isOverdue ? 'bg-rose-50/30' : ''}`}
                  >
                    <td className="px-4 py-3.5">
                      {fu.leadId ? (
                        <Link
                          to={`${rolePrefix}/leads/${fu.leadId._id}`}
                          className="font-semibold text-slate-900 hover:text-blue-600"
                        >
                          {fu.leadId.customerName}
                        </Link>
                      ) : fu.customerId ? (
                        <Link
                          to={`${rolePrefix}/customers/${fu.customerId._id}`}
                          className="font-semibold text-slate-900 hover:text-blue-600"
                        >
                          {fu.customerId.customerName}
                        </Link>
                      ) : (
                        '—'
                      )}
                      <p className="text-xs text-slate-500">
                        {fu.leadId ? 'Lead' : fu.customerId ? 'Customer' : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{fu.followUpType}</td>
                    <td className="px-4 py-3.5">
                      <p className="text-slate-900">{formatDate(fu.followUpDate)}</p>
                      {fu.followUpTime && <p className="text-xs text-slate-500">{fu.followUpTime}</p>}
                      {fu.isOverdue && (
                        <span className="inline-block mt-0.5 text-[11px] font-semibold text-rose-600">
                          Overdue
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <p className="truncate text-slate-700">{fu.discussionNotes}</p>
                      {fu.outcome && (
                        <p className="text-xs text-emerald-700 truncate">Outcome: {fu.outcome}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {fu.assignedSalesExecutive?.name || '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={fu.followUpStatus} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`${rolePrefix}/followups/${fu._id}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        {fu.followUpStatus === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => {
                              setCompleteTarget(fu);
                              setOutcomeText(fu.outcome || '');
                              setNextFollowUpDate('');
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50"
                            title="Mark Completed"
                          >
                            <CheckCircle className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFollowUp(fu);
                            setFormOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(fu)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPageChange={(newPage) => setPage(newPage)} />
        </div>
      )}

      <FollowUpFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingFollowUp(null);
        }}
        onSaved={loadFollowUps}
        initialFollowUp={editingFollowUp}
        leads={leads}
        customers={customers}
        assignees={assignees}
      />

      {/* Complete Modal */}
      <Modal
        isOpen={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        title="Complete Follow-up"
        subtitle={completeTarget?.followUpType}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCompleteSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Outcome Summary</label>
            <textarea
              rows="3"
              value={outcomeText}
              onChange={(e) => setOutcomeText(e.target.value)}
              placeholder="Client approved proposal / requested callback..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Next Follow-up Date (Optional)
            </label>
            <input
              type="date"
              value={nextFollowUpDate}
              onChange={(e) => setNextFollowUpDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCompleteTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionLoading}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-50"
            >
              {actionLoading ? 'Completing...' : 'Mark Completed'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={actionLoading}
        title="Delete Follow-up"
        message="Are you sure you want to delete this follow-up record?"
        confirmLabel="Delete"
      />
    </div>
  );
};

export default FollowUpsPage;
