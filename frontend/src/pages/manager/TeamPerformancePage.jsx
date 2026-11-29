import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Users, Eye, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import reportService from '../../services/reportService';
import { ROLE_LABELS } from '../../utils/constants';
import { extractErrorMessage } from '../../utils/formatters';
import UserAvatar from '../../components/common/UserAvatar';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';

const TeamPerformancePage = () => {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    try {
      const res = await reportService.getSalesPerformanceReport();
      setMembers(res.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load sales team performance'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Sales Team</h2>
          <p className="text-sm text-slate-500">
            Performance metrics and profiles for your authorized sales team members
          </p>
        </div>
        <button
          type="button"
          onClick={loadTeam}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Loading team members..." />
        </div>
      ) : members.length === 0 ? (
        <EmptyState
          title="No team members assigned"
          description="Your team currently has no assigned Sales Executives."
          icon={Users}
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">User ID</th>
                  <th className="px-5 py-3 font-semibold">Team Member</th>
                  <th className="px-5 py-3 font-semibold">Role</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Assigned Leads</th>
                  <th className="px-5 py-3 font-semibold">Converted</th>
                  <th className="px-5 py-3 font-semibold">Conv. Rate</th>
                  <th className="px-5 py-3 font-semibold">Pending F/U</th>
                  <th className="px-5 py-3 font-semibold text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.executiveId} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 border border-slate-200">
                        {m.userCode || '—'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/manager/team/${m.executiveId}`}
                        className="flex items-center gap-3 group"
                      >
                        <UserAvatar name={m.name} role={m.role} size="sm" />
                        <div>
                          <span className="font-semibold text-slate-900 group-hover:text-blue-600 block">
                            {m.name}
                          </span>
                          <span className="text-xs text-slate-500">{m.email}</span>
                        </div>
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      {ROLE_LABELS[m.role] || m.role}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge value={m.isActive ? 'Active' : 'Inactive'} />
                    </td>
                    <td className="px-5 py-3.5 font-medium">{m.totalLeads}</td>
                    <td className="px-5 py-3.5 font-semibold text-emerald-700">{m.convertedLeads}</td>
                    <td className="px-5 py-3.5">{m.conversionRate}%</td>
                    <td className="px-5 py-3.5">
                      <span>{m.pendingFollowUps}</span>
                      {m.overdueFollowUps > 0 && (
                        <span className="ml-1.5 text-xs text-rose-600 font-medium">
                          ({m.overdueFollowUps} overdue)
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        to={`/manager/team/${m.executiveId}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamPerformancePage;
