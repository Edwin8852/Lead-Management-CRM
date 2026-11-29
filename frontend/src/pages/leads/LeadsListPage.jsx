import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  Eye,
  Edit2,
  Trash2,
  UserPlus,
  ArrowRightCircle
} from 'lucide-react';
import { toast } from 'sonner';
import leadService from '../../services/leadService';
import userService from '../../services/userService';
import customerService from '../../services/customerService';
import { useAuth } from '../../context/AuthContext';
import {
  LEAD_STATUS,
  LEAD_PRIORITIES,
  LEAD_SOURCES,
  ROLES,
  getRolePrefix
} from '../../utils/constants';
import {
  extractErrorMessage,
  formatDate,
  buildInvitationModalInfo,
  validateAddressValue,
  validateNotesValue
} from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import LeadFormModal from '../../components/forms/LeadFormModal';
import InvitationLinkModal from '../../components/forms/InvitationLinkModal';

const LeadsListPage = () => {
  const { user } = useAuth();
  const canManageTeam = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;
  const rolePrefix = getRolePrefix(user?.role);

  const [leads, setLeads] = useState([]);
  const [meta, setMeta] = useState(null);
  const [assignees, setAssignees] = useState([]);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [assignModalLead, setAssignModalLead] = useState(null);
  const [selectedAssigneeId, setSelectedAssigneeId] = useState('');
  const [convertModalLead, setConvertModalLead] = useState(null);
  const [convertAddress, setConvertAddress] = useState('');
  const [convertNotes, setConvertNotes] = useState('');
  const [convertErrors, setConvertErrors] = useState({ address: '', notes: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [invitationModalInfo, setInvitationModalInfo] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadAssignees = useCallback(async () => {
    if (!canManageTeam) return;
    try {
      const params =
        user?.role === ROLES.MANAGER
          ? { scope: 'assignable', isActive: 'true' }
          : { isActive: 'true' };
      const res = await userService.getUsers(params);
      const list = (res.data?.users || []).filter((u) =>
        ['manager', 'sales_executive'].includes(u.role)
      );
      setAssignees(list);
    } catch {
      // Non-critical if user lacks list permission
    }
  }, [canManageTeam, user?.role]);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 10, sort: 'desc' };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;
      if (sourceFilter) params.source = sourceFilter;

      const res = await leadService.getLeads(params);
      setLeads(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load leads'));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, priorityFilter, sourceFilter]);

  useEffect(() => {
    loadAssignees();
  }, [loadAssignees]);

  useEffect(() => {
    const t = setTimeout(loadLeads, 250);
    return () => clearTimeout(t);
  }, [loadLeads]);

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignModalLead || !selectedAssigneeId) {
      toast.error('Please select an executive');
      return;
    }
    setActionLoading(true);
    try {
      await leadService.assignLead(assignModalLead._id, selectedAssigneeId);
      toast.success('Lead assigned successfully');
      setAssignModalLead(null);
      loadLeads();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to assign lead'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleConvertSubmit = async (e) => {
    e.preventDefault();
    if (!convertModalLead || actionLoading) return;

    const addressCheck = validateAddressValue(convertAddress);
    const notesCheck = validateNotesValue(convertNotes);
    if (addressCheck.error || notesCheck.error) {
      setConvertErrors({
        address: addressCheck.error || '',
        notes: notesCheck.error || ''
      });
      return;
    }

    setConvertErrors({ address: '', notes: '' });
    setActionLoading(true);
    try {
      const res = await customerService.convertLeadToCustomer(convertModalLead._id, {
        address: addressCheck.value,
        notes: notesCheck.value
      });
      const inv = res.data?.invitationStatus;
      if (inv?.attempted && inv.emailDeliveryStatus === 'SENT') {
        toast.success('Lead converted to customer and activation invitation sent!');
      } else if (inv?.attempted && inv.emailDeliveryStatus === 'FAILED') {
        toast.warning(
          `Lead converted to customer, but invitation email failed: ${inv.message}`
        );
        if (inv.invitationUrl) {
          setInvitationModalInfo(buildInvitationModalInfo(res.data?.customer, inv));
        }
      } else {
        toast.success('Lead converted to customer successfully');
      }
      setConvertModalLead(null);
      setConvertAddress('');
      setConvertNotes('');
      loadLeads();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to convert lead'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteLead = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    try {
      await leadService.deleteLead(deleteTarget._id);
      toast.success('Lead deleted successfully');
      setDeleteTarget(null);
      loadLeads();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete lead'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleQuickStatusChange = async (leadId, newStatus) => {
    try {
      await leadService.updateLeadStatus(leadId, newStatus);
      toast.success(`Status updated to ${newStatus}`);
      loadLeads();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update status'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Leads Pipeline</h2>
          <p className="text-sm text-slate-500">
            Track prospects, update pipeline stages, assign owners, and convert leads
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingLead(null);
            setFormModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Lead
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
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
          {LEAD_STATUS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Priorities</option>
          {LEAD_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => {
            setSourceFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Sources</option>
          {LEAD_SOURCES.map((src) => (
            <option key={src} value={src}>
              {src}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Loading leads..." />
        </div>
      ) : leads.length === 0 ? (
        <EmptyState
          title="No leads found"
          description="Create your first lead or adjust search and filter parameters."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Lead</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Source</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Assigned To</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => (
                  <tr key={lead._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5">
                      <Link
                        to={`${rolePrefix}/leads/${lead._id}`}
                        className="font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {lead.customerName}
                      </Link>
                      {lead.companyName && (
                        <p className="text-xs text-slate-500">{lead.companyName}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <p>{lead.phoneNumber}</p>
                      {lead.email && <p className="text-xs text-slate-500">{lead.email}</p>}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{lead.leadSource}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={lead.priority || 'Medium'} />
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={lead.leadStatus}
                        onChange={(e) => handleQuickStatusChange(lead._id, e.target.value)}
                        className="text-xs font-medium px-2 py-1 rounded-md border border-slate-300 bg-white"
                      >
                        {LEAD_STATUS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {lead.assignedSalesExecutive?.name || (
                        <span className="text-xs text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 text-xs">
                      {formatDate(lead.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`${rolePrefix}/leads/${lead._id}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLead(lead);
                            setFormModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="Edit Lead"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {canManageTeam && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssignModalLead(lead);
                              setSelectedAssigneeId(
                                lead.assignedSalesExecutive?._id || lead.assignedSalesExecutive || ''
                              );
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                            title="Assign Lead"
                          >
                            <UserPlus className="w-4 h-4" />
                          </button>
                        )}
                        {lead.leadStatus !== 'Converted' && lead.leadStatus !== 'Lost' && (
                          <button
                            type="button"
                            onClick={() => {
                              setConvertModalLead(lead);
                              setConvertAddress('');
                              setConvertNotes(lead.notes || '');
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50"
                            title="Convert to Customer"
                          >
                            <ArrowRightCircle className="w-4 h-4" />
                          </button>
                        )}
                        {canManageTeam && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(lead)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete Lead"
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

      {/* Add/Edit Lead Modal */}
      <LeadFormModal
        isOpen={formModalOpen}
        onClose={() => {
          setFormModalOpen(false);
          setEditingLead(null);
        }}
        onSaved={loadLeads}
        initialLead={editingLead}
        assignees={assignees}
      />

      {/* Assign Lead Modal */}
      <Modal
        isOpen={Boolean(assignModalLead)}
        onClose={() => setAssignModalLead(null)}
        title="Assign Lead"
        subtitle={assignModalLead?.customerName}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Select Sales Executive or Manager
            </label>
            <select
              value={selectedAssigneeId}
              onChange={(e) => setSelectedAssigneeId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Choose user --</option>
              {assignees.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.role === 'manager' ? 'Manager' : 'Sales Exec'})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAssignModalLead(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionLoading}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
            >
              {actionLoading ? 'Assigning...' : 'Assign Lead'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Convert Lead Modal */}
      <Modal
        isOpen={Boolean(convertModalLead)}
        onClose={() => {
          setConvertModalLead(null);
          setConvertErrors({ address: '', notes: '' });
        }}
        title="Convert Lead to Customer"
        subtitle={`Converting ${convertModalLead?.customerName}`}
        maxWidth="max-w-md"
      >
        <form noValidate onSubmit={handleConvertSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Billing / Office Address</label>
            <input
              type="text"
              value={convertAddress}
              onChange={(e) => {
                const nextVal = e.target.value;
                setConvertAddress(nextVal);
                if (convertErrors.address) {
                  setConvertErrors((prev) => ({
                    ...prev,
                    address: validateAddressValue(nextVal).error || ''
                  }));
                }
              }}
              placeholder="123 Business Pkwy, City"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {convertErrors.address && (
              <p className="mt-1 text-xs text-rose-600">{convertErrors.address}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Customer Notes</label>
            <textarea
              rows="3"
              value={convertNotes}
              onChange={(e) => {
                const nextVal = e.target.value;
                setConvertNotes(nextVal);
                if (convertErrors.notes) {
                  setConvertErrors((prev) => ({
                    ...prev,
                    notes: validateNotesValue(nextVal).error || ''
                  }));
                }
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {convertErrors.notes && (
              <p className="mt-1 text-xs text-rose-600">{convertErrors.notes}</p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setConvertModalLead(null);
                setConvertErrors({ address: '', notes: '' });
              }}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionLoading}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-50"
            >
              {actionLoading ? 'Converting...' : 'Confirm Conversion'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteLead}
        loading={actionLoading}
        title="Delete Lead"
        message={`Are you sure you want to delete "${deleteTarget?.customerName}"? Associated follow-ups will also be removed.`}
        confirmLabel="Delete Lead"
      />

      <InvitationLinkModal
        isOpen={Boolean(invitationModalInfo)}
        onClose={() => setInvitationModalInfo(null)}
        invitationInfo={invitationModalInfo}
      />
    </div>
  );
};

export default LeadsListPage;
