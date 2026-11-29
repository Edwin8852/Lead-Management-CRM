import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Lock } from 'lucide-react';
import { toast } from 'sonner';
import activityService from '../../services/activityService';
import { useAuth } from '../../context/AuthContext';
import { getRolePrefix } from '../../utils/constants';
import { extractErrorMessage, formatDateTime } from '../../utils/formatters';
import Spinner from '../../components/common/Spinner';

const ActivityDetailsPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const rolePrefix = getRolePrefix(user?.role);
  const [activity, setActivity] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await activityService.getActivityById(id);
        setActivity(res.data);
      } catch (err) {
        toast.error(extractErrorMessage(err, 'Failed to load activity'));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading activity..." />
      </div>
    );
  }

  if (!activity) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
        <p className="text-sm text-slate-600">Activity record not found.</p>
        <Link to={`${rolePrefix}/activities`} className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600 font-medium">
          <ArrowLeft className="w-4 h-4" /> Back to Activities
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <Link to={`${rolePrefix}/activities`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600">
        <ArrowLeft className="w-4 h-4" /> Back to Activities
      </Link>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
          <span className="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200">
            {activity.activityType}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Lock className="w-3.5 h-3.5" /> Read-Only Audit Record
          </span>
        </div>

        <p className="text-base font-medium text-slate-900">{activity.description}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-2">
          <div className="p-3 bg-slate-50 rounded-lg">
            <p className="text-xs text-slate-500">Performed By</p>
            <p className="font-medium text-slate-900">{activity.performedBy?.name || 'System'}</p>
            <p className="text-xs text-slate-500">{activity.performedBy?.email}</p>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg">
            <p className="text-xs text-slate-500">Timestamp</p>
            <p className="font-medium text-slate-900">{formatDateTime(activity.createdAt)}</p>
          </div>
        </div>

        {(activity.leadId || activity.customerId) && (
          <div className="flex flex-wrap gap-3 pt-2">
            {activity.leadId && (
              <Link
                to={`${rolePrefix}/leads/${activity.leadId._id}`}
                className="text-sm text-blue-600 hover:underline font-medium"
              >
                View Lead: {activity.leadId.customerName}
              </Link>
            )}
            {activity.customerId && (
              <Link
                to={`${rolePrefix}/customers/${activity.customerId._id}`}
                className="text-sm text-emerald-600 hover:underline font-medium"
              >
                View Customer: {activity.customerId.customerName}
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ActivityDetailsPage;
