import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  Mail,
  Building,
  Calendar,
  Edit2,
  ArrowRightCircle,
  Plus
} from 'lucide-react';
import { toast } from 'sonner';
import leadService from '../../services/leadService';
import userService from '../../services/userService';
import customerService from '../../services/customerService';
import followUpService from '../../services/followUpService';
import { useAuth } from '../../context/AuthContext';
import { FOLLOW_UP_TYPES, LEAD_STATUS, ROLES, getRolePrefix } from '../../utils/constants';
import { extractErrorMessage, formatDate, formatDateTime } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import Modal from '../../components/common/Modal';
import LeadFormModal from '../../components/forms/LeadFormModal';

const LeadDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canManageTeam = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;
  const rolePrefix = getRolePrefix(user?.role);

  const [lead, setLead] = useState(null);
  const [assignees, setAssignees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);

  const [fuOpen, setFuOpen] = useState(false);
  const [fuDate, setFuDate] = useState('');
  const [fuTime, setFuTime] = useState('');
  const [fuType, setFuType] = useState('Phone Call');
  const [fuNotes, setFuNotes] = useState('');
  const [fuSubmitting, setFuSubmitting] = useState(false);

  const loadLead = useCallback(async () => {
    setLoading(true);
    try {
      const res = await leadService.getLeadById(id);
      setLead(res.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load lead details'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadLead();
    if (canManageTeam) {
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
    }
  }, [loadLead, canManageTeam, user?.role]);

  const handleStatusChange = async (newStatus) => {
    try {
      await leadService.updateLeadStatus(id, newStatus);
      toast.success(`Lead status updated to ${newStatus}`);
      loadLead();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update lead status'));
    }
  };

  const handleConvert = async () => {
    try {
      const res = await customerService.convertLeadToCustomer(id, {});
      const inv = res.data?.invitationStatus;
      if (inv?.attempted && inv.emailDeliveryStatus === 'SENT') {
        toast.success('Lead converted to customer and activation invitation sent!');
      } else if (inv?.attempted && inv.emailDeliveryStatus === 'FAILED') {
        toast.warning(
          `Lead converted to customer, but invitation email failed: ${inv.message}`
        );
      } else {
        toast.success('Lead converted to customer!');
      }
      const newCustomerId = res.data?.customer?._id;
      if (newCustomerId) {
        navigate(`${rolePrefix}/customers/${newCustomerId}`);
      } else {
        loadLead();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Conversion failed'));
    }
  };

  const handleAddFollowUp = async (e) => {
    e.preventDefault();
    if (!fuDate || !fuNotes.trim()) {
      toast.error('Follow-up date and discussion notes are required');
      return;
    }
    setFuSubmitting(true);
    try {
      await followUpService.createFollowUp({
        leadId: id,
        followUpDate: fuDate,
        followUpTime: fuTime,
        followUpType: fuType,
        discussionNotes: fuNotes
      });
      toast.success('Follow-up scheduled');
      setFuOpen(false);
      setFuDate('');
      setFuTime('');
      setFuNotes('');
      loadLead();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to schedule follow-up'));
    } finally {
      setFuSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading lead details..." />
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
        <p className="text-sm text-slate-600">Lead not found or you lack access permission.</p>
        <Link to={`${rolePrefix}/leads`} className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600 font-medium">
          <ArrowLeft className="w-4 h-4" /> Back to Leads
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Link to={`${rolePrefix}/leads`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600">
          <ArrowLeft className="w-4 h-4" /> Back to Leads
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Edit2 className="w-4 h-4" />
            Edit Lead
          </button>
          <button
            type="button"
            onClick={() => setFuOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Add Follow-up
          </button>
          {lead.leadStatus !== 'Converted' && lead.leadStatus !== 'Lost' && (
            <button
              type="button"
              onClick={handleConvert}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              <ArrowRightCircle className="w-4 h-4" />
              Convert to Customer
            </button>
          )}
        </div>
      </div>

      {/* Main Details Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-bold text-slate-900">{lead.customerName}</h2>
              <StatusBadge value={lead.leadStatus} />
              <StatusBadge value={lead.priority || 'Medium'} />
            </div>
            <p className="text-sm text-slate-500 mt-1">
              {lead.interestedService || 'General Inquiry'} · Source: {lead.leadSource}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Pipeline Stage:</span>
            <select
              value={lead.leadStatus}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="text-sm font-medium px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
            >
              {LEAD_STATUS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-5 text-sm">
          <div className="flex items-center gap-3 p-3.5 rounded-lg bg-slate-50">
            <Phone className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <p className="text-xs text-slate-500">Phone</p>
              <p className="font-medium text-slate-900">{lead.phoneNumber}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3.5 rounded-lg bg-slate-50">
            <Mail className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Email</p>
              <p className="font-medium text-slate-900 truncate">{lead.email || '—'}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3.5 rounded-lg bg-slate-50">
            <Building className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <p className="text-xs text-slate-500">Company</p>
              <p className="font-medium text-slate-900">{lead.companyName || '—'}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3.5 rounded-lg bg-slate-50">
            <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <p className="text-xs text-slate-500">Next Follow-up</p>
              <p className="font-medium text-slate-900">{formatDate(lead.nextFollowUpDate)}</p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/40">
            <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Assigned Executive</p>
            <p className="font-medium text-slate-900">
              {lead.assignedSalesExecutive?.name || 'Unassigned'}
            </p>
            {lead.assignedSalesExecutive?.email && (
              <p className="text-xs text-slate-500">{lead.assignedSalesExecutive.email}</p>
            )}
          </div>
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/40">
            <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Notes</p>
            <p className="text-slate-700 whitespace-pre-line">{lead.notes || 'No notes recorded.'}</p>
          </div>
        </div>
      </div>

      {/* Follow-up History */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Follow-up History ({lead.totalFollowUps || 0})
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {(lead.followUpHistory || []).length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">No follow-ups logged yet.</p>
          ) : (
            lead.followUpHistory.map((fu) => (
              <div key={fu._id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{fu.followUpType}</span>
                    <StatusBadge value={fu.followUpStatus} />
                  </div>
                  <p className="text-sm text-slate-700 mt-1">{fu.discussionNotes}</p>
                  {fu.outcome && (
                    <p className="text-xs text-emerald-700 mt-0.5 font-medium">Outcome: {fu.outcome}</p>
                  )}
                </div>
                <div className="text-xs text-slate-500 sm:text-right shrink-0">
                  <p>Scheduled: {formatDateTime(fu.followUpDate)}</p>
                  {fu.followUpTime && <p>Time: {fu.followUpTime}</p>}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <LeadFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={loadLead}
        initialLead={lead}
        assignees={assignees}
      />

      <Modal
        isOpen={fuOpen}
        onClose={() => setFuOpen(false)}
        title="Schedule Follow-up"
        subtitle={`Lead: ${lead.customerName}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddFollowUp} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date *</label>
              <input
                type="date"
                value={fuDate}
                onChange={(e) => setFuDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Time</label>
              <input
                type="text"
                value={fuTime}
                onChange={(e) => setFuTime(e.target.value)}
                placeholder="10:30 AM"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
            <select
              value={fuType}
              onChange={(e) => setFuType(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {FOLLOW_UP_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Discussion Notes *</label>
            <textarea
              rows="3"
              value={fuNotes}
              onChange={(e) => setFuNotes(e.target.value)}
              required
              placeholder="Meeting agenda or summary..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFuOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={fuSubmitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
            >
              {fuSubmitting ? 'Saving...' : 'Schedule'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default LeadDetailsPage;
