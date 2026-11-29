import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Target,
  Activity,
  CheckCircle2,
  Clock,
  AlertCircle,
  TrendingUp,
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { toast } from 'sonner';
import dashboardService from '../../services/dashboardService';
import { extractErrorMessage, formatDate } from '../../utils/formatters';
import StatCard from '../../components/dashboard/StatCard';
import Spinner from '../../components/common/Spinner';
import UserAvatar from '../../components/common/UserAvatar';

const CHART_COLORS = ['#2563eb', '#4f46e5', '#f59e0b', '#9333ea', '#10b981', '#ef4444'];

const ManagerDashboard = () => {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [statusBreakdown, setStatusBreakdown] = useState([]);
  const [followUpsQueue, setFollowUpsQueue] = useState({ upcoming: [], overdue: [] });

  const loadManagerDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, statusRes, fuRes] = await Promise.all([
        dashboardService.getSummary(),
        dashboardService.getLeadsByStatus(),
        dashboardService.getFollowUps({ limit: 5 })
      ]);
      setSummary(sumRes.data);
      setStatusBreakdown(statusRes.data?.breakdown || []);
      setFollowUpsQueue({
        upcoming: fuRes.data?.upcoming || [],
        overdue: fuRes.data?.overdue || []
      });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load Manager dashboard'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadManagerDashboard();
  }, [loadManagerDashboard]);

  if (loading) {
    return (
      <div className="py-24">
        <Spinner size="lg" label="Loading team workspace..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Team Overview</h2>
          <p className="text-sm text-slate-500">
            Authorized sales team pipeline, conversion performance, and scheduled follow-ups
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/manager/assign-leads"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium shadow-sm"
          >
            Assign Leads
          </Link>
          <button
            type="button"
            onClick={loadManagerDashboard}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* Manager Team Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          title="Team Total Leads"
          value={summary?.totalLeads ?? 0}
          subtitle={`${summary?.leadsCreatedToday ?? 0} created today`}
          icon={Target}
          tone="blue"
        />
        <StatCard
          title="Team Active Leads"
          value={summary?.activeLeads ?? 0}
          subtitle={`${summary?.qualifiedLeads ?? 0} qualified · ${summary?.interestedLeads ?? 0} interested`}
          icon={Activity}
          tone="indigo"
        />
        <StatCard
          title="Team Converted Leads"
          value={summary?.convertedLeads ?? 0}
          subtitle={`${summary?.totalCustomers ?? 0} team customers`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Team Pending Follow-ups"
          value={summary?.pendingFollowUps ?? 0}
          subtitle={`${summary?.upcomingFollowUps ?? 0} upcoming`}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Overdue Follow-ups"
          value={summary?.overdueFollowUps ?? 0}
          subtitle="Require immediate action"
          icon={AlertCircle}
          tone="rose"
        />
        <StatCard
          title="Team Sales Performance"
          value={`${summary?.conversionPercentage ?? 0}%`}
          subtitle={`${summary?.teamSize ?? 0} assigned sales executives`}
          icon={TrendingUp}
          tone="purple"
        />
      </div>

      {/* Team Pipeline Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Team Lead Pipeline</h3>
            <Link to="/manager/leads" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              Team Leads <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {statusBreakdown.every((s) => s.count === 0) ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              No team lead pipeline data yet
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusBreakdown} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={4} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} name="Team Leads" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Team Conversion & Sources</h3>
            <Link to="/manager/reports" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              Team Reports <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {(summary?.leadSourceDistribution || []).length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              No team lead source data available yet
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={summary?.leadSourceDistribution || []}
                    dataKey="count"
                    nameKey="source"
                    cx="50%"
                    cy="45%"
                    outerRadius="70%"
                    label={({ percentage }) => `${percentage}%`}
                  >
                    {(summary?.leadSourceDistribution || []).map((_, index) => (
                      <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Team Sales Executive Performance & Follow-up Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-w-0">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Team Sales Executive Performance</h3>
            <Link to="/manager/team" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              Sales Team <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Team Member</th>
                  <th className="px-5 py-3 font-semibold">Leads</th>
                  <th className="px-5 py-3 font-semibold">Qualified</th>
                  <th className="px-5 py-3 font-semibold">Converted</th>
                  <th className="px-5 py-3 font-semibold">Conv. Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(summary?.salesExecutivePerformance || []).length === 0 ? (
                  <tr>
                    <td colSpan="5" className="px-5 py-8 text-center text-slate-500">
                      No team member lead performance recorded yet.
                    </td>
                  </tr>
                ) : (
                  summary.salesExecutivePerformance.map((exec) => (
                    <tr key={exec.executiveId} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-900">
                        <Link
                          to={`/manager/team/${exec.executiveId}`}
                          className="flex items-center gap-3 hover:text-blue-600 transition-colors"
                        >
                          <UserAvatar name={exec.name} role={exec.role} size="xs" />
                          <div>
                            <span>{exec.name}</span>
                            <span className="block text-xs text-slate-500 font-normal">
                              {exec.userCode ? `${exec.userCode} · ` : ''}
                              {exec.email}
                            </span>
                          </div>
                        </Link>
                      </td>
                      <td className="px-5 py-3">{exec.totalLeads}</td>
                      <td className="px-5 py-3">{exec.qualifiedLeads}</td>
                      <td className="px-5 py-3 font-medium text-emerald-700">{exec.convertedLeads}</td>
                      <td className="px-5 py-3">{exec.conversionPercentage}%</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-w-0">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Team Follow-up Overview</h3>
            <Link to="/manager/followups" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {followUpsQueue.overdue.length === 0 && followUpsQueue.upcoming.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">No pending team follow-ups.</p>
            ) : (
              <>
                {followUpsQueue.overdue.map((fu) => (
                  <Link
                    key={fu._id}
                    to={`/manager/followups/${fu._id}`}
                    className="px-5 py-3 flex items-center justify-between gap-2 bg-rose-50/40 hover:bg-rose-50 transition-colors"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {fu.leadId?.customerName || fu.customerId?.customerName || 'Follow-up'}
                      </p>
                      <p className="text-xs text-rose-600 truncate">
                        Overdue · {formatDate(fu.followUpDate)}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-100 text-rose-700 shrink-0">
                      Overdue
                    </span>
                  </Link>
                ))}
                {followUpsQueue.upcoming.map((fu) => (
                  <Link
                    key={fu._id}
                    to={`/manager/followups/${fu._id}`}
                    className="px-5 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {fu.leadId?.customerName || fu.customerId?.customerName || 'Follow-up'}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {fu.followUpType} · {formatDate(fu.followUpDate)}
                      </p>
                    </div>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                      Upcoming
                    </span>
                  </Link>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ManagerDashboard;
