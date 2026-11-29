import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Target,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  Clock,
  AlertCircle,
  Percent,
  RefreshCw,
  ArrowRight,
  Activity as ActivityIcon,
  CheckSquare
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { toast } from 'sonner';
import dashboardService from '../../services/dashboardService';
import activityService from '../../services/activityService';
import { extractErrorMessage, formatDate, formatDateTime } from '../../utils/formatters';
import StatCard from '../../components/dashboard/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';

const SalesDashboard = () => {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [statusBreakdown, setStatusBreakdown] = useState([]);
  const [recentLeads, setRecentLeads] = useState([]);
  const [followUpsQueue, setFollowUpsQueue] = useState({ upcoming: [], overdue: [] });
  const [assignedTasks, setAssignedTasks] = useState([]);
  const [recentActivities, setRecentActivities] = useState([]);

  const loadSalesDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, statusRes, leadsRes, fuRes, tasksRes, actRes] = await Promise.all([
        dashboardService.getSummary(),
        dashboardService.getLeadsByStatus(),
        dashboardService.getRecentLeads({ limit: 5 }),
        dashboardService.getFollowUps({ limit: 5 }),
        dashboardService.getTasks({ limit: 5 }),
        activityService.getActivities({ page: 1, limit: 6 })
      ]);
      setSummary(sumRes.data);
      setStatusBreakdown(statusRes.data?.breakdown || []);
      setRecentLeads(leadsRes.data || []);
      setFollowUpsQueue({
        upcoming: fuRes.data?.upcoming || [],
        overdue: fuRes.data?.overdue || []
      });
      setAssignedTasks(tasksRes.data || []);
      setRecentActivities(actRes.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load personal dashboard'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSalesDashboard();
  }, [loadSalesDashboard]);

  if (loading) {
    return (
      <div className="py-24">
        <Spinner size="lg" label="Loading your sales workspace..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Sales Workspace</h2>
          <p className="text-sm text-slate-500">
            Personal assigned leads, conversion progress, upcoming follow-ups, and recent activities
          </p>
        </div>
        <button
          type="button"
          onClick={loadSalesDashboard}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Personal Sales Executive Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="My Total Leads"
          value={summary?.totalLeads ?? 0}
          subtitle={`${summary?.leadsCreatedToday ?? 0} assigned today`}
          icon={Target}
          tone="blue"
        />
        <StatCard
          title="My New Leads"
          value={summary?.newLeads ?? 0}
          subtitle={`${summary?.contactedLeads ?? 0} contacted`}
          icon={Sparkles}
          tone="indigo"
        />
        <StatCard
          title="My Qualified Leads"
          value={(summary?.qualifiedLeads ?? 0) + (summary?.interestedLeads ?? 0)}
          subtitle={`${summary?.qualifiedLeads ?? 0} qualified · ${summary?.interestedLeads ?? 0} interested`}
          icon={TrendingUp}
          tone="purple"
        />
        <StatCard
          title="My Converted Leads"
          value={summary?.convertedLeads ?? 0}
          subtitle={`${summary?.totalCustomers ?? 0} customers`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="My Pending Follow-ups"
          value={summary?.pendingFollowUps ?? 0}
          subtitle={`${summary?.upcomingFollowUps ?? 0} upcoming`}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="My Overdue Follow-ups"
          value={summary?.overdueFollowUps ?? 0}
          subtitle="Needs immediate action"
          icon={AlertCircle}
          tone="rose"
        />
        <StatCard
          title="My Conversion Rate"
          value={`${summary?.conversionPercentage ?? 0}%`}
          subtitle={`${summary?.completedFollowUps ?? 0} completed follow-ups`}
          icon={Percent}
          tone="emerald"
        />
        <StatCard
          title="My Assigned Tasks"
          value={(summary?.pendingTasks ?? 0) + (summary?.inProgressTasks ?? 0)}
          subtitle={`${summary?.completedTasks ?? 0} completed`}
          icon={CheckSquare}
          tone="blue"
        />
      </div>

      {/* My Lead Status Overview + My Performance Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">My Lead Status Overview</h3>
            <Link to="/sales/leads" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              My Leads <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {statusBreakdown.every((s) => s.count === 0) ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              No assigned leads in your pipeline yet
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusBreakdown} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={4} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} name="My Leads" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">My Performance</h3>
              <Link to="/sales/performance" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1">
                Details <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="space-y-3 pt-4 text-sm">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-slate-600">Active Pipeline</span>
                <span className="font-bold text-slate-900">{summary?.activeLeads ?? 0}</span>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-slate-600">My Customers</span>
                <span className="font-bold text-slate-900">{summary?.totalCustomers ?? 0}</span>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-slate-600">Completed Follow-ups</span>
                <span className="font-bold text-slate-900">{summary?.completedFollowUps ?? 0}</span>
              </div>
              <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <span className="text-emerald-800 font-medium">Conversion Rate</span>
                <span className="font-bold text-emerald-700">{summary?.conversionPercentage ?? 0}%</span>
              </div>
            </div>
          </div>
          <Link
            to="/sales/performance"
            className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            View My Performance Analytics
          </Link>
        </div>
      </div>

      {/* Bottom Row: My Lead Pipeline + Upcoming Follow-ups + My Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-w-0">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">My Lead Pipeline</h3>
            <Link to="/sales/leads" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentLeads.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">No assigned leads yet.</p>
            ) : (
              recentLeads.map((lead) => (
                <Link
                  key={lead._id}
                  to={`/sales/leads/${lead._id}`}
                  className="px-5 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0 pr-3">
                    <p className="text-sm font-medium text-slate-900 truncate">{lead.customerName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {lead.companyName || lead.phoneNumber} · {lead.leadSource}
                    </p>
                  </div>
                  <StatusBadge value={lead.leadStatus} />
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-w-0">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">My Upcoming Follow-ups</h3>
            <Link to="/sales/followups" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {followUpsQueue.overdue.length === 0 && followUpsQueue.upcoming.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">No pending follow-ups.</p>
            ) : (
              <>
                {followUpsQueue.overdue.map((fu) => (
                  <Link
                    key={fu._id}
                    to={`/sales/followups/${fu._id}`}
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
                    to={`/sales/followups/${fu._id}`}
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

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-w-0">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">My Assigned Tasks</h3>
            <Link to="/sales/tasks" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {assignedTasks.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">No assigned tasks yet.</p>
            ) : (
              assignedTasks.map((t) => (
                <Link
                  key={t._id}
                  to={`/sales/tasks/${t._id}`}
                  className="px-5 py-3 flex items-center justify-between hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0 pr-3">
                    <p className="text-sm font-medium text-slate-900 truncate">{t.title}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {t.priority} Priority · {t.dueDate ? formatDate(t.dueDate) : 'No due date'}
                    </p>
                  </div>
                  <StatusBadge value={t.status} />
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">My Recent Activities</h3>
            <Link to="/sales/activities" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentActivities.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">No recent activities yet.</p>
            ) : (
              recentActivities.map((act) => (
                <Link
                  key={act._id}
                  to={`/sales/activities/${act._id}`}
                  className="px-5 py-3 flex items-start gap-3 hover:bg-slate-50 transition-colors"
                >
                  <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                    <ActivityIcon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm text-slate-800 truncate">{act.description}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{formatDateTime(act.createdAt)}</p>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SalesDashboard;
