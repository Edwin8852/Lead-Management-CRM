import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Phone, Mail, Building, MapPin, Edit2, Target, Send, RefreshCw, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import customerService from '../../services/customerService';
import userService from '../../services/userService';
import { useAuth } from '../../context/AuthContext';
import { ROLES, getRolePrefix } from '../../utils/constants';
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
import CustomerFormModal from '../../components/forms/CustomerFormModal';
import InvitationLinkModal from '../../components/forms/InvitationLinkModal';

const CustomerDetailsPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const canManageTeam = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;
  const rolePrefix = getRolePrefix(user?.role);

  const [customer, setCustomer] = useState(null);
  const [assignees, setAssignees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [resending, setResending] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [invitationModalInfo, setInvitationModalInfo] = useState(null);

  const loadCustomer = useCallback(async () => {
    setLoading(true);
    try {
      const res = await customerService.getCustomerById(id);
      setCustomer(res.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load customer details'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadCustomer();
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
  }, [loadCustomer, canManageTeam, user?.role]);

  const handleResendInvitation = async () => {
    if (!customer) return;
    setResending(true);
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
      setResending(false);
      loadCustomer();
    }
  };

  const handleRegenerateInvitation = async () => {
    if (!customer) return;
    setRegenerating(true);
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
      setRegenerating(false);
      loadCustomer();
    }
  };

  if (loading) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading customer details..." />
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
        <p className="text-sm text-slate-600">Customer not found or access denied.</p>
        <Link to={`${rolePrefix}/customers`} className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600 font-medium">
          <ArrowLeft className="w-4 h-4" /> Back to Customers
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to={`${rolePrefix}/customers`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600">
          <ArrowLeft className="w-4 h-4" /> Back to Customers
        </Link>
        {canManageTeam && (
          <div className="flex items-center gap-2 flex-wrap">
            {customer.email && !isInvitationAccepted(customer) && (
              <>
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResendInvitation}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-sm font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" /> {resending ? 'Sending...' : 'Resend Invitation'}
                </button>
                <button
                  type="button"
                  disabled={regenerating}
                  onClick={handleRegenerateInvitation}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                >
                  <RefreshCw className="w-4 h-4" /> {regenerating ? 'Generating...' : 'Regenerate Link'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Edit2 className="w-4 h-4" /> Edit Customer
            </button>
          </div>
        )}
      </div>

      {!isInvitationAccepted(customer) &&
        (getDisplayEmailDeliveryStatus(customer) === 'FAILED' ||
          customer.invitationStatus?.status === 'Failed') && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs sm:text-sm text-amber-900">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Portal Activation Email Failed</p>
                <p className="text-amber-800 mt-0.5">
                  {customer.invitationStatus?.lastError || 'SMTP delivery failed.'}
                </p>
              </div>
            </div>
            {canManageTeam && customer.email && (
              <button
                type="button"
                disabled={regenerating}
                onClick={handleRegenerateInvitation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {regenerating ? 'Generating...' : 'Generate Manual Link'}
              </button>
            )}
          </div>
        )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-bold text-slate-900">{customer.customerName}</h2>
              <StatusBadge value={customer.customerStatus} />
              <StatusBadge value={getDisplayInvitationStatus(customer)} />
            </div>
            <p className="text-xs text-slate-500 mt-1">Customer since {formatDate(customer.createdAt)}</p>
          </div>
          {customer.sourceLead && (
            <Link
              to={`${rolePrefix}/leads/${customer.sourceLead._id}`}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium hover:bg-blue-100"
            >
              <Target className="w-4 h-4" />
              Original Lead: {customer.sourceLead.customerName} ({customer.sourceLead.leadSource})
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-5 text-sm">
          <div className="flex items-center gap-3 p-3.5 rounded-lg bg-slate-50">
            <Phone className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <p className="text-xs text-slate-500">Phone</p>
              <p className="font-medium text-slate-900">{customer.phoneNumber}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3.5 rounded-lg bg-slate-50">
            <Mail className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Email</p>
              <p className="font-medium text-slate-900 truncate">{customer.email || '—'}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3.5 rounded-lg bg-slate-50">
            <Building className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <p className="text-xs text-slate-500">Company</p>
              <p className="font-medium text-slate-900">{customer.companyName || '—'}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3.5 rounded-lg bg-slate-50">
            <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <p className="text-xs text-slate-500">Address</p>
              <p className="font-medium text-slate-900">{customer.address || '—'}</p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/40">
            <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Account Owner</p>
            <p className="font-medium text-slate-900">
              {customer.assignedSalesExecutive?.name || 'Unassigned'}
            </p>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/40">
            <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Portal Invitation</p>
            <div className="flex items-center gap-2 flex-wrap mt-1">
              <StatusBadge value={getDisplayInvitationStatus(customer)} />
              <StatusBadge value={getDisplayEmailDeliveryStatus(customer)} />
            </div>
            <p className="text-xs text-slate-500 mt-2">
              {isInvitationAccepted(customer)
                ? `Accepted: ${formatDateTime(customer.invitationStatus?.acceptedAt)}`
                : `Expires: ${formatDateTime(customer.invitationStatus?.expiresAt)}`}
            </p>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/40">
            <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Notes</p>
            <p className="text-slate-700 whitespace-pre-line">{customer.notes || 'No notes recorded.'}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Related Follow-up History ({customer.totalFollowUps || 0})
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {(customer.followUpHistory || []).length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">No follow-ups recorded.</p>
          ) : (
            customer.followUpHistory.map((fu) => (
              <div key={fu._id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{fu.followUpType}</span>
                    <StatusBadge value={fu.followUpStatus} />
                  </div>
                  <p className="text-sm text-slate-700 mt-1">{fu.discussionNotes}</p>
                  {fu.outcome && <p className="text-xs text-emerald-700 mt-0.5">Outcome: {fu.outcome}</p>}
                </div>
                <span className="text-xs text-slate-500">{formatDateTime(fu.followUpDate)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {canManageTeam && (
        <CustomerFormModal
          isOpen={editOpen}
          onClose={() => setEditOpen(false)}
          onSaved={loadCustomer}
          initialCustomer={customer}
          assignees={assignees}
        />
      )}

      <InvitationLinkModal
        isOpen={Boolean(invitationModalInfo)}
        onClose={() => setInvitationModalInfo(null)}
        invitationInfo={invitationModalInfo}
      />
    </div>
  );
};

export default CustomerDetailsPage;
