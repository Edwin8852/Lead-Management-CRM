import { useEffect, useState, useCallback } from 'react';
import { CalendarClock, Clock, UserCheck, RefreshCw, AlertCircle, Tag } from 'lucide-react';
import { toast } from 'sonner';
import customerService from '../../services/customerService';
import { extractErrorMessage, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';

const FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
  { key: 'overdue', label: 'Overdue' }
];

const CustomerFollowUpsPage = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [followUps, setFollowUps] = useState([]);
  const [summary, setSummary] = useState({ total: 0, upcoming: 0, completed: 0, overdue: 0 });

  const loadFollowUps = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await customerService.getPortalFollowUps({ status: filter });
      setFollowUps(res.data?.followUps || []);
      setSummary(res.data?.summary || { total: 0, upcoming: 0, completed: 0, overdue: 0 });
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to load your follow-ups');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadFollowUps();
  }, [loadFollowUps]);

  const countForTab = (key) => {
    if (key === 'all') return summary.total ?? 0;
    if (key === 'upcoming') return summary.upcoming ?? 0;
    if (key === 'completed') return summary.completed ?? 0;
    if (key === 'overdue') return summary.overdue ?? 0;
    return 0;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Follow-ups</h2>
          <p className="text-sm text-slate-500">
            Read-only schedule of calls, meetings, and follow-ups associated with your account
          </p>
        </div>
        <button
          type="button"
          onClick={loadFollowUps}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-2 flex-wrap">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors border ${
                active
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-xs font-semibold ${
                  active ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {countForTab(tab.key)}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-sm text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadFollowUps}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Loading follow-ups..." />
        </div>
      ) : followUps.length === 0 ? (
        <EmptyState
          title="No follow-ups found"
          description={
            filter === 'all'
              ? 'No follow-ups are currently recorded for your customer account.'
              : `No ${filter} follow-ups match the selected filter.`
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {followUps.map((fu) => (
            <div
              key={fu._id}
              className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-semibold text-slate-900">{fu.title}</h3>
                  <StatusBadge value={fu.status || fu.followUpStatus} />
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                    <Tag className="w-3 h-3" />
                    {fu.followUpType}
                  </span>
                </div>
                <p className="text-sm text-slate-600">{fu.description}</p>
                <div className="flex items-center gap-4 flex-wrap pt-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                    Representative: {fu.assignedRepresentative?.name || 'Assigned Team'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                    Date: {formatDate(fu.followUpDate)}
                  </span>
                  {fu.followUpTime && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      Time: {fu.followUpTime}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CustomerFollowUpsPage;
