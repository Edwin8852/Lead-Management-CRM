import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, User } from 'lucide-react';
import { toast } from 'sonner';
import followUpService from '../../services/followUpService';
import { useAuth } from '../../context/AuthContext';
import { getRolePrefix } from '../../utils/constants';
import { extractErrorMessage, formatDate, formatDateTime } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';

const FollowUpDetailsPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const rolePrefix = getRolePrefix(user?.role);
  const [followUp, setFollowUp] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await followUpService.getFollowUpById(id);
        setFollowUp(res.data);
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Failed to load follow-up'));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading follow-up..." />
      </div>
    );
  }

  if (!followUp) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
        <p className="text-sm text-slate-600">Follow-up not found.</p>
        <Link to={`${rolePrefix}/followups`} className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600 font-medium">
          <ArrowLeft className="w-4 h-4" /> Back to Follow-ups
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <Link to={`${rolePrefix}/followups`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600">
        <ArrowLeft className="w-4 h-4" /> Back to Follow-ups
      </Link>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{followUp.followUpType}</h2>
            <p className="text-sm text-slate-500">
              {followUp.leadId
                ? `Lead: ${followUp.leadId.customerName}`
                : followUp.customerId
                ? `Customer: ${followUp.customerId.customerName}`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {followUp.isOverdue && (
              <StatusBadge value="Overdue" className="bg-rose-100 text-rose-700 border-rose-200" />
            )}
            <StatusBadge value={followUp.followUpStatus} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="p-3.5 rounded-lg bg-slate-50 flex items-center gap-3">
            <Calendar className="w-4 h-4 text-blue-600" />
            <div>
              <p className="text-xs text-slate-500">Date</p>
              <p className="font-medium text-slate-900">{formatDate(followUp.followUpDate)}</p>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 flex items-center gap-3">
            <Clock className="w-4 h-4 text-blue-600" />
            <div>
              <p className="text-xs text-slate-500">Time</p>
              <p className="font-medium text-slate-900">{followUp.followUpTime || '—'}</p>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 flex items-center gap-3">
            <User className="w-4 h-4 text-blue-600" />
            <div>
              <p className="text-xs text-slate-500">Assigned Executive</p>
              <p className="font-medium text-slate-900">
                {followUp.assignedSalesExecutive?.name || '—'}
              </p>
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase text-slate-500 mb-1">Discussion Notes</h3>
          <p className="text-sm text-slate-800 whitespace-pre-line bg-slate-50 p-4 rounded-lg border border-slate-200">
            {followUp.discussionNotes}
          </p>
        </div>

        {followUp.outcome && (
          <div>
            <h3 className="text-xs font-semibold uppercase text-slate-500 mb-1">Outcome</h3>
            <p className="text-sm text-emerald-800 bg-emerald-50 p-4 rounded-lg border border-emerald-200">
              {followUp.outcome}
            </p>
          </div>
        )}

        <div className="text-xs text-slate-400 pt-2 border-t border-slate-100 flex justify-between">
          <span>Created: {formatDateTime(followUp.createdAt)}</span>
          <span>Next Follow-up: {formatDate(followUp.nextFollowUpDate)}</span>
        </div>
      </div>
    </div>
  );
};

export default FollowUpDetailsPage;
