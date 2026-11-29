import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Eye, Edit2, Trash2, Send, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import customerService from '../../services/customerService';
import userService from '../../services/userService';
import { useAuth } from '../../context/AuthContext';
import { CUSTOMER_STATUS, ROLES, getRolePrefix } from '../../utils/constants';
import {
  extractErrorMessage,
  formatDate,
  formatDateTime,
  isInvitationAccepted,
  getDisplayInvitationStatus,
  getDisplayEmailDeliveryStatus,
  buildInvitationModalInfo
} from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import CustomerFormModal from '../../components/forms/CustomerFormModal';
import InvitationLinkModal from '../../components/forms/InvitationLinkModal';

const CustomersListPage = () => {
  const { user } = useAuth();
  const canManageTeam = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;
  const rolePrefix = getRolePrefix(user?.role);

  const [customers, setCustomers] = useState([]);
  const [meta, setMeta] = useState(null);
  const [assignees, setAssignees] = useState([]);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [resendingId, setResendingId] = useState(null);
  const [regeneratingId, setRegeneratingId] = useState(null);
  const [invitationModalInfo, setInvitationModalInfo] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!canManageTeam) return;
    const params =
      user?.role === ROLES.MANAGER
        ? { scope: 'assignable', isActive: 'true' }
        : { isActive: 'true' };
    userService
      .getUsers(params)
      .then((res) =>
        setAssignees(
          (res.data?.users || []).filter((u) => ['manager', 'sales_executive'].includes(u.role))
        )
      )
      .catch(() => { });
  }, [canManageTeam, user?.role]);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 10, sort: 'desc' };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      const res = await customerService.getCustomers(params);
      setCustomers(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load customers'));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadCustomers, 250);
    return () => clearTimeout(t);
  }, [loadCustomers]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    try {
      await customerService.deleteCustomer(deleteTarget._id);
      toast.success('Customer deleted successfully');
      setDeleteTarget(null);
      loadCustomers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete customer'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleResendInvitation = async (customer) => {
    setResendingId(customer._id);
    try {
      const res = await customerService.resendInvitation(customer._id);
      const inv = res.data?.invitationStatus;
      if (inv?.emailDeliveryStatus === 'FAILED') {
        toast.warning(
          inv.message || 'Email delivery failed. Use the generated link to invite the customer manually.'
        );
        if (inv.invitationUrl) {
          setInvitationModalInfo(buildInvitationModalInfo(res.data?.customer || customer, inv));
        }
      } else {
        toast.success(`Activation invitation sent to ${customer.email}`);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to resend invitation email'));
    } finally {
      setResendingId(null);
      loadCustomers();
    }
  };

  const handleRegenerateInvitation = async (customer) => {
    setRegeneratingId(customer._id);
    try {
      const res = await customerService.regenerateInvitation(customer._id);
      const inv = res.data?.invitationStatus;
      if (inv?.invitationUrl) {
        setInvitationModalInfo(buildInvitationModalInfo(res.data?.customer || customer, inv));
      }
      toast.success('Fresh invitation link generated');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to generate invitation link'));
    } finally {
      setRegeneratingId(null);
      loadCustomers();
    }
  };

  const handleCustomerSaved = (savedData) => {
    loadCustomers();
    const inv = savedData?.invitationStatus;
    if (inv?.invitationUrl && inv.emailDeliveryStatus === 'FAILED') {
      setInvitationModalInfo(buildInvitationModalInfo(savedData?.customer || savedData, inv));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Customers</h2>
          <p className="text-sm text-slate-500">
            Manage active accounts and leads converted into paying customers
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingCustomer(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, company, email, phone..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          {CUSTOMER_STATUS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Loading customers..." />
        </div>
      ) : customers.length === 0 ? (
        <EmptyState
          title="No customers found"
          description="Convert a qualified lead or add a customer record directly."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Source Lead</th>
                  <th className="px-4 py-3 font-semibold">Owner</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Invitation</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5">
                      <Link
                        to={`${rolePrefix}/customers/${c._id}`}
                        className="font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {c.customerName}
                      </Link>
                      {c.companyName && <p className="text-xs text-slate-500">{c.companyName}</p>}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <p>{c.phoneNumber}</p>
                      {c.email && <p className="text-xs text-slate-500">{c.email}</p>}
                    </td>
                    <td className="px-4 py-3.5">
                      {c.sourceLead ? (
                        <Link
                          to={`${rolePrefix}/leads/${c.sourceLead._id}`}
                          className="text-xs font-medium text-blue-600 hover:underline"
                        >
                          {c.sourceLead.customerName} ({c.sourceLead.leadSource})
                        </Link>
                      ) : (
                        <span className="text-xs text-slate-400">Direct Entry</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {c.assignedSalesExecutive?.name || 'Unassigned'}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={c.customerStatus} />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <StatusBadge value={getDisplayInvitationStatus(c)} />
                          {c.email && !isInvitationAccepted(c) && (
                            <StatusBadge value={getDisplayEmailDeliveryStatus(c)} />
                          )}
                        </div>
                        {!isInvitationAccepted(c) && c.invitationStatus?.expiresAt && (
                          <p className="text-[11px] text-slate-500">
                            Exp: {formatDateTime(c.invitationStatus.expiresAt)}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">{formatDate(c.createdAt)}</td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`${rolePrefix}/customers/${c._id}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="View Customer"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        {canManageTeam && c.email && !isInvitationAccepted(c) && (
                          <>
                            <button
                              type="button"
                              disabled={resendingId === c._id}
                              onClick={() => handleResendInvitation(c)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-50"
                              title="Resend Activation Email"
                            >
                              <Send className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={regeneratingId === c._id}
                              onClick={() => handleRegenerateInvitation(c)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 disabled:opacity-50"
                              title="Regenerate Invitation Link"
                            >
                              <RefreshCw className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {canManageTeam && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCustomer(c);
                              setModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                            title="Edit Customer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {canManageTeam && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete Customer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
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

      <CustomerFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingCustomer(null);
        }}
        onSaved={handleCustomerSaved}
        initialCustomer={editingCustomer}
        assignees={assignees}
      />

      <InvitationLinkModal
        isOpen={Boolean(invitationModalInfo)}
        onClose={() => setInvitationModalInfo(null)}
        invitationInfo={invitationModalInfo}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={actionLoading}
        title="Delete Customer"
        message={`Are you sure you want to delete customer "${deleteTarget?.customerName}"?`}
        confirmLabel="Delete"
      />
    </div>
  );
};

export default CustomersListPage;
