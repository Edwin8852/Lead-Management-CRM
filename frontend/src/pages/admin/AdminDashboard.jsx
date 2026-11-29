import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCog,
  Briefcase,
  Target,
  UserCheck,
  CheckCircle2,
  Clock,
  TrendingUp,
  RefreshCw,
  ArrowRight,
  Activity as ActivityIcon,
  ShieldCheck,
  UserX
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
import activityService from '../../services/activityService';
import { ROLE_LABELS } from '../../utils/constants';
import { extractErrorMessage, formatDateTime } from '../../utils/formatters';
import StatCard from '../../components/dashboard/StatCard';
import Spinner from '../../components/common/Spinner';
import UserAvatar from '../../components/common/UserAvatar';

const CHART_COLORS = ['#2563eb', '#4f46e5', '#f59e0b', '#9333ea', '#10b981', '#ef4444'];

const AdminDashboard = () => {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [statusBreakdown, setStatusBreakdown] = useState([]);
  const [recentActivities, setRecentActivities] = useState([]);

  const loadAdminDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, statusRes, actRes] = await Promise.all([
        dashboardService.getSummary(),
        dashboardService.getLeadsByStatus(),
        activityService.getActivities({ page: 1, limit: 6 })
      ]);
      setSummary(sumRes.data);
      setStatusBreakdown(statusRes.data?.breakdown || []);
      setRecentActivities(actRes.data || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load Admin dashboard'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminDashboard();
  }, [loadAdminDashboard]);

  if (loading) {
    return (
      <div className="py-24">
        <Spinner size="lg" label="Loading organization overview..." />
      </div>
    );
  }

  const userSummary = summary?.userSummary || {
    totalUsers: 0,
    activeUsers: 0,
    inactiveUsers: 0,
    totalManagers: 0,
    totalSalesExecutives: 0
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Organization CRM Overview</h2>
          <p className="text-sm text-slate-500">
            System-wide user governance, lead pipeline metrics, and overall sales performance
          </p>
        </div>
        <button
          type="button"
          onClick={loadAdminDashboard}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Admin Organization Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Users"
          value={userSummary.totalUsers}
          subtitle={`${userSummary.activeUsers} active · ${userSummary.inactiveUsers} inactive`}
          icon={Users}
          tone="slate"
        />
        <StatCard
          title="Total Managers"
          value={userSummary.totalManagers}
          subtitle="Sales team managers"
          icon={UserCog}
          tone="indigo"
        />
        <StatCard
          title="Sales Executives"
          value={userSummary.totalSalesExecutives}
          subtitle="Field & inside sales reps"
          icon={Briefcase}
          tone="blue"
        />
        <StatCard
          title="Total Leads"
          value={summary?.totalLeads ?? 0}
          subtitle={`${summary?.leadsCreatedToday ?? 0} today · ${summary?.leadsCreatedThisMonth ?? 0} this month`}
          icon={Target}
          tone="blue"
        />
        <StatCard
          title="Total Customers"
          value={summary?.totalCustomers ?? 0}
          subtitle="Converted & direct accounts"
          icon={UserCheck}
          tone="emerald"
        />
        <StatCard
          title="Converted Leads"
          value={summary?.convertedLeads ?? 0}
          subtitle={`${summary?.qualifiedLeads ?? 0} qualified · ${summary?.lostLeads ?? 0} lost`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Pending Follow-ups"
          value={summary?.pendingFollowUps ?? 0}
          subtitle={`${summary?.overdueFollowUps ?? 0} overdue · ${summary?.completedFollowUps ?? 0} completed`}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Overall Performance"
          value={`${summary?.conversionPercentage ?? 0}%`}
          subtitle="Organization conversion rate"
          icon={TrendingUp}
          tone="purple"
        />
      </div>

      {/* Section A: CRM Overview Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Organization Leads by Status</h3>
            <Link to="/admin/leads" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              All Leads <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {statusBreakdown.every((s) => s.count === 0) ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              No lead status data available yet
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusBreakdown} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={4} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} name="Leads" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Leads by Source</h3>
            <Link to="/admin/reports" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              Analytics <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {(summary?.leadSourceDistribution || []).length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              No lead source data available yet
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

      {/* Section B: User Overview & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">User Overview</h3>
            <Link to="/admin/users" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              Manage Users <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <Link
              to="/admin/users"
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-300 transition-colors"
            >
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-medium uppercase">Active Users</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900">{userSummary.activeUsers}</p>
              <p className="text-xs text-slate-500 mt-0.5">Enabled accounts</p>
            </Link>
            <Link
              to="/admin/users?role=manager"
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-300 transition-colors"
            >
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-medium uppercase">Managers</span>
                <UserCog className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900">{userSummary.totalManagers}</p>
              <p className="text-xs text-slate-500 mt-0.5">Team leads</p>
            </Link>
            <Link
              to="/admin/users?role=sales_executive"
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-300 transition-colors"
            >
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-medium uppercase">Sales Executives</span>
                <Briefcase className="w-4 h-4 text-blue-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900">{userSummary.totalSalesExecutives}</p>
              <p className="text-xs text-slate-500 mt-0.5">Assigned pipeline owners</p>
            </Link>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-medium uppercase">Inactive Users</span>
                <UserX className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-2xl font-bold text-slate-900">{userSummary.inactiveUsers}</p>
              <p className="text-xs text-slate-500 mt-0.5">Suspended access</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-w-0">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">User & System Activity Overview</h3>
            <Link to="/admin/activities" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {recentActivities.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">No activity logs recorded yet.</p>
            ) : (
              recentActivities.map((act) => (
                <Link
                  key={act._id}
                  to={`/admin/activities/${act._id}`}
                  className="px-5 py-3.5 flex items-start gap-3 hover:bg-slate-50 transition-colors"
                >
                  <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                    <ActivityIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-800 truncate">{act.description}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {act.performedBy?.name || 'System'} · {formatDateTime(act.createdAt)}
                    </p>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Section C: Organization Sales Performance Overview */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Sales Performance Overview</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Lead assignment & conversion metrics (select any executive to inspect their profile)
            </p>
          </div>
          <Link to="/admin/reports" className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0">
            Full Report <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 font-semibold">Team Member</th>
                <th className="px-5 py-3 font-semibold">Role</th>
                <th className="px-5 py-3 font-semibold">Assigned Leads</th>
                <th className="px-5 py-3 font-semibold">Qualified</th>
                <th className="px-5 py-3 font-semibold">Converted</th>
                <th className="px-5 py-3 font-semibold">Conversion Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(summary?.salesExecutivePerformance || []).length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-5 py-8 text-center text-slate-500">
                    No assigned lead performance data yet.
                  </td>
                </tr>
              ) : (
                summary.salesExecutivePerformance.map((exec) => (
                  <tr key={exec.executiveId} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-3">
                        <UserAvatar name={exec.name} role={exec.role} size="xs" />
                        <div>
                          <Link
                            to={`/admin/users/${exec.executiveId}`}
                            className="hover:text-blue-600 transition-colors"
                          >
                            {exec.name}
                          </Link>
                          <span className="block text-xs text-slate-500 font-normal">
                            {exec.userCode ? `${exec.userCode} · ` : ''}
                            {exec.email}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {ROLE_LABELS[exec.role] || exec.role}
                    </td>
                    <td className="px-5 py-3">{exec.totalLeads}</td>
                    <td className="px-5 py-3">{exec.qualifiedLeads}</td>
                    <td className="px-5 py-3 font-medium text-emerald-700">{exec.convertedLeads}</td>
                    <td className="px-5 py-3 font-medium">{exec.conversionPercentage}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
