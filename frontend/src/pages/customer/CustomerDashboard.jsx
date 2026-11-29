import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Building,
  Phone,
  Mail,
  UserCheck,
  CalendarClock,
  CheckCircle2,
  ListChecks,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  Hash,
  Calendar,
  Activity as ActivityIcon
} from 'lucide-react';
import { toast } from 'sonner';
import customerService from '../../services/customerService';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage, formatDate, formatDateTime } from '../../utils/formatters';
import StatCard from '../../components/dashboard/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';

const CustomerDashboard = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dashboardData, setDashboardData] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await customerService.getPortalDashboard();
      setDashboardData(res.data || null);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to load customer dashboard');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="py-24">
        <Spinner size="lg" label="Loading your customer portal..." />
      </div>
    );
  }

  const profile = dashboardData?.customer || null;
  const stats = dashboardData?.stats || {};
  const recentFollowUps = dashboardData?.recentFollowUps || [];
  const recentActivities = dashboardData?.recentActivities || [];
  const accountManager = profile?.accountManager || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Welcome, {profile?.customerName || user?.name || 'Customer'}
          </h2>
          <p className="text-sm text-slate-500">
            Track your account status, scheduled follow-ups, and recent updates
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-sm text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadDashboard}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Follow-ups"
          value={stats.totalFollowUps ?? 0}
          subtitle={`${stats.overdueFollowUps ?? 0} overdue`}
          icon={ListChecks}
          tone="blue"
        />
        <StatCard
          title="Upcoming Follow-ups"
          value={stats.upcomingFollowUps ?? 0}
          subtitle="Scheduled pending"
          icon={CalendarClock}
          tone="indigo"
        />
        <StatCard
          title="Completed Follow-ups"
          value={stats.completedFollowUps ?? 0}
          subtitle="Finished interactions"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Assigned Representative"
          value={accountManager?.name || 'Unassigned'}
          subtitle={accountManager?.email || 'Contact support via portal'}
          icon={UserCheck}
          tone="sky"
        />
      </div>

      {/* Customer Information Section */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Customer Information</h3>
            <p className="text-xs text-slate-500 mt-0.5">Registered customer profile details</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge value={profile?.customerStatus || 'Active'} />
            <StatusBadge value={profile?.isPortalActivated ? 'Activated' : 'Pending'} />
            <Link
              to="/customer/profile"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 ml-1"
            >
              View Profile <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-5 text-sm">
          <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50">
            <Hash className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Customer ID</p>
              <p className="font-mono text-xs font-semibold text-slate-900 break-all mt-0.5">
                {profile?._id || user?._id || '—'}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Customer Name</p>
              <p className="font-medium text-slate-900 truncate">
                {profile?.customerName || user?.name || '—'}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50">
            <Mail className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Email Address</p>
              <p className="font-medium text-slate-900 truncate">{profile?.email || user?.email || '—'}</p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50">
            <Phone className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-slate-500">Phone Number</p>
              <p className="font-medium text-slate-900">{profile?.phoneNumber || '—'}</p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50">
            <Building className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Company Name</p>
              <p className="font-medium text-slate-900 truncate">{profile?.companyName || '—'}</p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50">
            <Calendar className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-slate-500">Account Creation Date</p>
              <p className="font-medium text-slate-900">
                {formatDate(profile?.createdAt || user?.createdAt)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Panels: Recent Follow-ups & Recent Visible Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Follow-up Overview</h3>
            <Link
              to="/customer/follow-ups"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentFollowUps.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                No follow-ups scheduled for your account yet.
              </p>
            ) : (
              recentFollowUps.map((fu) => (
                <div
                  key={fu._id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900">{fu.title}</span>
                      <StatusBadge value={fu.status || fu.followUpStatus} />
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{fu.description}</p>
                  </div>
                  <div className="text-xs text-slate-500 shrink-0 sm:text-right">
                    <p>{formatDate(fu.followUpDate)}</p>
                    {fu.followUpTime && <p>{fu.followUpTime}</p>}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Recent Activity</h3>
            <Link
              to="/customer/contact"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Contact Us <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentActivities.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                No recent account activities to display.
              </p>
            ) : (
              recentActivities.map((act) => (
                <div key={act._id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600 shrink-0">
                      <ActivityIcon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-sm text-slate-800 truncate">{act.title}</span>
                  </div>
                  <span className="text-xs text-slate-500 shrink-0">
                    {formatDateTime(act.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerDashboard;
