import { useEffect, useState, useCallback } from 'react';
import {
  Target,
  CheckCircle2,
  TrendingUp,
  UserCheck,
  Clock,
  ClipboardList,
  RefreshCw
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
import reportService from '../../services/reportService';
import { extractErrorMessage, formatDate } from '../../utils/formatters';
import StatCard from '../../components/dashboard/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';

const MyPerformancePage = () => {
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState(null);
  const [statusData, setStatusData] = useState([]);
  const [conversions, setConversions] = useState([]);

  const loadPersonalReport = useCallback(async () => {
    setLoading(true);
    try {
      const [perfRes, statusRes, convRes] = await Promise.all([
        reportService.getSalesPerformanceReport(),
        reportService.getLeadStatusReport(),
        reportService.getConversionReport({ page: 1, limit: 10 })
      ]);
      const list = perfRes.data || [];
      setMetrics(list[0] || null);
      setStatusData(statusRes.data?.report || []);
      setConversions(convRes.data?.conversions || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load personal performance'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPersonalReport();
  }, [loadPersonalReport]);

  if (loading) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading your performance metrics..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Performance</h2>
          <p className="text-sm text-slate-500">
            Personal conversion analytics, lead pipeline distribution, and completed follow-ups
          </p>
        </div>
        <button
          type="button"
          onClick={loadPersonalReport}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          title="My Total Leads"
          value={metrics?.totalLeads ?? 0}
          subtitle={`${metrics?.activeLeads ?? 0} active`}
          icon={Target}
          tone="blue"
        />
        <StatCard
          title="My Converted Leads"
          value={metrics?.convertedLeads ?? 0}
          subtitle={`${metrics?.conversionRate ?? 0}% conversion rate`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="My Customers"
          value={metrics?.totalCustomers ?? 0}
          subtitle="Assigned & converted accounts"
          icon={UserCheck}
          tone="indigo"
        />
        <StatCard
          title="My Pending Follow-ups"
          value={metrics?.pendingFollowUps ?? 0}
          subtitle={`${metrics?.overdueFollowUps ?? 0} overdue`}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Completed Follow-ups"
          value={metrics?.completedFollowUps ?? 0}
          subtitle="Logged interactions"
          icon={ClipboardList}
          tone="purple"
        />
        <StatCard
          title="Conversion Rate"
          value={`${metrics?.conversionRate ?? 0}%`}
          subtitle="Personal win rate"
          icon={TrendingUp}
          tone="emerald"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm min-w-0">
        <h3 className="text-sm font-semibold text-slate-900 mb-4">My Pipeline Status Breakdown</h3>
        {statusData.every((s) => s.count === 0) ? (
          <div className="h-64 flex items-center justify-center text-sm text-slate-400">
            No assigned lead status data recorded yet
          </div>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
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

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">My Converted Customers</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 font-semibold">Customer</th>
                <th className="px-5 py-3 font-semibold">Source</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Converted Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {conversions.length === 0 ? (
                <tr>
                  <td colSpan="4" className="px-5 py-8 text-center text-slate-500">
                    No converted customers yet.
                  </td>
                </tr>
              ) : (
                conversions.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {c.customerName}
                      {c.companyName && (
                        <span className="block text-xs text-slate-500 font-normal">{c.companyName}</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{c.sourceLead?.leadSource || '—'}</td>
                    <td className="px-5 py-3">
                      <StatusBadge value={c.customerStatus} />
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">{formatDate(c.createdAt)}</td>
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

export default MyPerformancePage;
