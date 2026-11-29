import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Activity as ActivityIcon, Plus, Eye, Lock } from 'lucide-react';
import { toast } from 'sonner';
import activityService from '../../services/activityService';
import userService from '../../services/userService';
import leadService from '../../services/leadService';
import customerService from '../../services/customerService';
import { useAuth } from '../../context/AuthContext';
import { ACTIVITY_TYPES, ROLES, getRolePrefix } from '../../utils/constants';
import { extractErrorMessage, formatDateTime } from '../../utils/formatters';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';

const ActivitiesPage = () => {
  const { user } = useAuth();
  const canFilterUsers = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;
  const rolePrefix = getRolePrefix(user?.role);
  const visibleActivityTypes =
    user?.role === ROLES.ADMIN
      ? ACTIVITY_TYPES
      : ACTIVITY_TYPES.filter((t) => !['USER_CREATED', 'USER_UPDATED'].includes(t));

  const [activities, setActivities] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  const [usersList, setUsersList] = useState([]);
  const [leads, setLeads] = useState([]);
  const [customers, setCustomers] = useState([]);

  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [linkLeadId, setLinkLeadId] = useState('');
  const [linkCustomerId, setLinkCustomerId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (canFilterUsers) {
      const params = user?.role === ROLES.MANAGER ? { scope: 'assignable' } : {};
      userService.getUsers(params).then((r) => setUsersList(r.data?.users || [])).catch(() => { });
    }
    leadService.getLeads({ limit: 100 }).then((r) => setLeads(r.data || [])).catch(() => { });
    customerService.getCustomers({ limit: 100 }).then((r) => setCustomers(r.data || [])).catch(() => { });
  }, [canFilterUsers, user?.role]);

  const loadActivities = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (typeFilter) params.activityType = typeFilter;
      if (userFilter) params.userId = userFilter;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await activityService.getActivities(params);
      setActivities(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load activities'));
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, userFilter, startDate, endDate]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  const handleCreateActivity = async (e) => {
    e.preventDefault();
    if (!description.trim()) {
      toast.error('Description is required');
      return;
    }
    setSubmitting(true);
    try {
      await activityService.createActivity({
        activityType: 'OTHER',
        description: description.trim(),
        leadId: linkLeadId || null,
        customerId: linkCustomerId || null
      });
      toast.success('Activity recorded');
      setModalOpen(false);
      setDescription('');
      setLinkLeadId('');
      setLinkCustomerId('');
      loadActivities();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to record activity'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900">Activity Timeline</h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
              <Lock className="w-3 h-3" /> Immutable Audit Log
            </span>
          </div>
          <p className="text-sm text-slate-500">
            Chronological audit trail of CRM updates, assignments, conversions, and notes
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Log Note
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Activity Types</option>
          {visibleActivityTypes.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        {canFilterUsers && (
          <select
            value={userFilter}
            onChange={(e) => {
              setUserFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Users</option>
            {usersList.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name}
              </option>
            ))}
          </select>
        )}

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
          <Spinner label="Loading activity timeline..." />
        </div>
      ) : activities.length === 0 ? (
        <EmptyState title="No activities recorded" description="CRM actions will appear here automatically." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="divide-y divide-slate-100">
            {activities.map((act) => (
              <div
                key={act._id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50"
              >
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                    <ActivityIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {act.activityType}
                      </span>
                      <span className="text-xs text-slate-500">
                        by <span className="font-medium text-slate-700">{act.performedBy?.name || 'User'}</span>
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 mt-1">{act.description}</p>
                    <div className="flex items-center gap-3 mt-1 text-xs">
                      {act.leadId && (
                        <Link to={`${rolePrefix}/leads/${act.leadId._id}`} className="text-blue-600 hover:underline">
                          Lead: {act.leadId.customerName}
                        </Link>
                      )}
                      {act.customerId && (
                        <Link
                          to={`${rolePrefix}/customers/${act.customerId._id}`}
                          className="text-emerald-600 hover:underline"
                        >
                          Customer: {act.customerId.customerName}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <span className="text-xs text-slate-500">{formatDateTime(act.createdAt)}</span>
                  <Link
                    to={`${rolePrefix}/activities/${act._id}`}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                    title="View Details"
                  >
                    <Eye className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
          <Pagination meta={meta} onPageChange={(newPage) => setPage(newPage)} />
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Activity Note"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateActivity} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description *</label>
            <textarea
              rows="3"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              placeholder="Summary of interaction or milestone..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Related Lead (Optional)</label>
            <select
              value={linkLeadId}
              onChange={(e) => setLinkLeadId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">None</option>
              {leads.map((l) => (
                <option key={l._id} value={l._id}>
                  {l.customerName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Related Customer (Optional)
            </label>
            <select
              value={linkCustomerId}
              onChange={(e) => setLinkCustomerId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">None</option>
              {customers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.customerName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Record Activity'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ActivitiesPage;
