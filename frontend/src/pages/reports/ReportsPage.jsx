import { useEffect, useState, useCallback } from 'react';
import { Download } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { toast } from 'sonner';
import reportService from '../../services/reportService';
import userService from '../../services/userService';
import { useAuth } from '../../context/AuthContext';
import { FOLLOW_UP_STATUS, LEAD_STATUS, ROLES } from '../../utils/constants';
import { extractErrorMessage, formatDate, exportToCsv } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';

const REPORT_TABS = [
  { id: 'leads', label: 'Leads Report' },
  { id: 'lead-status', label: 'Lead Status' },
  { id: 'lead-source', label: 'Lead Sources' },
  { id: 'sales-performance', label: 'Sales Performance' },
  { id: 'conversions', label: 'Conversions' },
  { id: 'follow-ups', label: 'Follow-ups' },
  { id: 'overdue-followups', label: 'Overdue Follow-ups' }
];

const ReportsPage = () => {
  const { user } = useAuth();
  const canFilterExecutive = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;

  const [activeTab, setActiveTab] = useState('leads');
  const [loadedTab, setLoadedTab] = useState('');
  const [loading, setLoading] = useState(true);
  const [reportData, setReportData] = useState(null);
  const [meta, setMeta] = useState(null);
  const [executives, setExecutives] = useState([]);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [executiveFilter, setExecutiveFilter] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!canFilterExecutive) return;
    const params = user?.role === ROLES.MANAGER ? { scope: 'assignable' } : {};
    userService
      .getUsers(params)
      .then((res) =>
        setExecutives(
          (res.data?.users || []).filter((u) => ['manager', 'sales_executive'].includes(u.role))
        )
      )
      .catch(() => {});
  }, [canFilterExecutive, user?.role]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      if (canFilterExecutive && executiveFilter) params.executive = executiveFilter;
      if (statusFilter && (activeTab === 'leads' || activeTab === 'follow-ups')) {
        params.status = statusFilter;
      }
      if (['leads', 'conversions', 'follow-ups', 'overdue-followups'].includes(activeTab)) {
        params.page = page;
        params.limit = 15;
      }

      let res;
      if (activeTab === 'leads') res = await reportService.getLeadsReport(params);
      else if (activeTab === 'lead-status') res = await reportService.getLeadStatusReport(params);
      else if (activeTab === 'lead-source') res = await reportService.getLeadSourceReport(params);
      else if (activeTab === 'sales-performance')
        res = await reportService.getSalesPerformanceReport(params);
      else if (activeTab === 'conversions') res = await reportService.getConversionReport(params);
      else if (activeTab === 'follow-ups') res = await reportService.getFollowUpsReport(params);
      else res = await reportService.getOverdueFollowUpsReport(params);

      setReportData(res.data);
      setLoadedTab(activeTab);
      setMeta(res.meta || null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to generate report'));
    } finally {
      setLoading(false);
    }
  }, [activeTab, startDate, endDate, statusFilter, executiveFilter, page, canFilterExecutive]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleTabChange = (tabId) => {
    setLoading(true);
    setReportData(null);
    setMeta(null);
    setLoadedTab('');
    setActiveTab(tabId);
    setStatusFilter('');
    setPage(1);
  };

  const handleExportCsv = () => {
    let rows = [];
    if (activeTab === 'leads' && Array.isArray(reportData)) {
      rows = reportData.map((l) => ({
        Name: l.customerName,
        Company: l.companyName,
        Email: l.email,
        Phone: l.phoneNumber,
        Source: l.leadSource,
        Priority: l.priority,
        Status: l.leadStatus,
        AssignedTo: l.assignedSalesExecutive?.name || '',
        CreatedAt: formatDate(l.createdAt)
      }));
    } else if (activeTab === 'lead-status' && reportData?.report) {
      rows = reportData.report.map((r) => ({
        Status: r.status,
        Count: r.count,
        Percentage: `${r.percentage}%`
      }));
    } else if (activeTab === 'lead-source' && reportData?.report) {
      rows = reportData.report.map((r) => ({
        Source: r.source,
        TotalLeads: r.totalLeads,
        ConvertedLeads: r.convertedLeads,
        LostLeads: r.lostLeads,
        ConversionRate: `${r.conversionRate}%`
      }));
    } else if (activeTab === 'sales-performance' && Array.isArray(reportData)) {
      rows = reportData.map((r) => ({
        Name: r.name,
        Email: r.email,
        Role: r.role,
        TotalLeads: r.totalLeads,
        ConvertedLeads: r.convertedLeads,
        ConversionRate: `${r.conversionRate}%`,
        Customers: r.totalCustomers,
        CompletedFollowUps: r.completedFollowUps,
        PendingFollowUps: r.pendingFollowUps,
        OverdueFollowUps: r.overdueFollowUps
      }));
    } else if (activeTab === 'conversions' && reportData?.conversions) {
      rows = reportData.conversions.map((c) => ({
        Customer: c.customerName,
        Company: c.companyName,
        Email: c.email,
        Phone: c.phoneNumber,
        LeadSource: c.sourceLead?.leadSource || '',
        Owner: c.assignedSalesExecutive?.name || '',
        ConvertedAt: formatDate(c.createdAt)
      }));
    } else if (
      (activeTab === 'follow-ups' || activeTab === 'overdue-followups') &&
      reportData?.followUps
    ) {
      rows = reportData.followUps.map((f) => ({
        Target: f.leadId?.customerName || f.customerId?.customerName || '',
        Type: f.followUpType,
        Date: formatDate(f.followUpDate),
        Status: f.followUpStatus,
        Overdue: f.isOverdue ? 'Yes' : 'No',
        Executive: f.assignedSalesExecutive?.name || '',
        Notes: f.discussionNotes
      }));
    }

    if (rows.length === 0) {
      toast.error('No rows available to export');
      return;
    }
    exportToCsv(`crm-${activeTab}-report.csv`, rows);
    toast.success('Report exported to CSV');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Analytics & Reports</h2>
          <p className="text-sm text-slate-500">
            Live MongoDB aggregation reports filtered by date range, status, and team scope
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      {/* Report Selector Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleTabChange(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        {(activeTab === 'leads' || activeTab === 'follow-ups') && (
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Statuses</option>
              {(activeTab === 'leads' ? LEAD_STATUS : FOLLOW_UP_STATUS).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        )}
        {canFilterExecutive && (
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Executive</label>
            <select
              value={executiveFilter}
              onChange={(e) => {
                setExecutiveFilter(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Team Members</option>
              {executives.map((ex) => (
                <option key={ex._id} value={ex._id}>
                  {ex.userCode ? `${ex.userCode} - ` : ''}
                  {ex.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Report Content */}
      {loading || loadedTab !== activeTab ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Generating report..." />
        </div>
      ) : (
        <>
          {activeTab === 'leads' && (() => {
            const leadsRows = Array.isArray(reportData) ? reportData : [];
            return (
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                {leadsRows.length === 0 ? (
                  <EmptyState title="No leads match your filters" />
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-3">Customer</th>
                            <th className="px-4 py-3">Source</th>
                            <th className="px-4 py-3">Priority</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Executive</th>
                            <th className="px-4 py-3">Created</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {leadsRows.map((l, idx) => (
                            <tr key={l._id || idx} className="hover:bg-slate-50">
                              <td className="px-4 py-3 font-medium text-slate-900">
                                {l.customerName}
                                {l.companyName && (
                                  <span className="block text-xs text-slate-500 font-normal">
                                    {l.companyName}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3">{l.leadSource}</td>
                              <td className="px-4 py-3">
                                <StatusBadge value={l.priority || 'Medium'} />
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge value={l.leadStatus} />
                              </td>
                              <td className="px-4 py-3">{l.assignedSalesExecutive?.name || '—'}</td>
                              <td className="px-4 py-3 text-xs text-slate-500">{formatDate(l.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Pagination meta={meta} onPageChange={(p) => setPage(p)} />
                  </>
                )}
              </div>
            );
          })()}

          {activeTab === 'lead-status' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 mb-4">
                  Lead Distribution by Status (Total: {reportData?.totalLeads ?? 0})
                </h3>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={reportData?.report || []} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="status" tick={{ fontSize: 11 }} minTickGap={4} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} name="Leads" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-w-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Count</th>
                        <th className="px-4 py-3">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(reportData?.report || []).map((row) => (
                        <tr key={row.status}>
                          <td className="px-4 py-3">
                            <StatusBadge value={row.status} />
                          </td>
                          <td className="px-4 py-3 font-semibold">{row.count}</td>
                          <td className="px-4 py-3">{row.percentage}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'lead-source' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 mb-4">Lead Sources & Conversions</h3>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={reportData?.report || []} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="source" tick={{ fontSize: 11 }} minTickGap={4} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="totalLeads" fill="#2563eb" name="Total Leads" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="convertedLeads" fill="#10b981" name="Converted" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-w-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">Source</th>
                        <th className="px-4 py-3">Total</th>
                        <th className="px-4 py-3">Converted</th>
                        <th className="px-4 py-3">Conv. Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(reportData?.report || []).length === 0 ? (
                        <tr>
                          <td colSpan="4" className="p-6 text-center text-slate-500">
                            No lead source data.
                          </td>
                        </tr>
                      ) : (
                        reportData.report.map((row) => (
                          <tr key={row.source}>
                            <td className="px-4 py-3 font-medium">{row.source}</td>
                            <td className="px-4 py-3">{row.totalLeads}</td>
                            <td className="px-4 py-3 text-emerald-700 font-medium">{row.convertedLeads}</td>
                            <td className="px-4 py-3">{row.conversionRate}%</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'sales-performance' && (() => {
            const perfRows = Array.isArray(reportData) ? reportData : [];
            return (
              <div className="space-y-6">
                {perfRows.length > 0 && (
                  <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 mb-4">Executive Conversion Comparison</h3>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={perfRows} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} minTickGap={4} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: '12px' }} />
                          <Bar dataKey="totalLeads" fill="#2563eb" name="Total Leads" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="convertedLeads" fill="#10b981" name="Converted" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="completedFollowUps" fill="#6366f1" name="Completed Follow-ups" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-3">Executive</th>
                          <th className="px-4 py-3">Leads</th>
                          <th className="px-4 py-3">Converted</th>
                          <th className="px-4 py-3">Conv. Rate</th>
                          <th className="px-4 py-3">Customers</th>
                          <th className="px-4 py-3">Completed F/U</th>
                          <th className="px-4 py-3">Overdue F/U</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {perfRows.length === 0 ? (
                          <tr>
                            <td colSpan="7" className="p-6 text-center text-slate-500">
                              No sales performance data available.
                            </td>
                          </tr>
                        ) : (
                          perfRows.map((r, idx) => (
                            <tr key={r.executiveId || r._id || idx} className="hover:bg-slate-50">
                              <td className="px-4 py-3 font-medium text-slate-900">
                                {r.name}
                                <span className="block text-xs text-slate-500 font-normal">
                                  {r.userCode ? `${r.userCode} · ` : ''}
                                  {r.email}
                                </span>
                              </td>
                              <td className="px-4 py-3">{r.totalLeads}</td>
                              <td className="px-4 py-3 text-emerald-700 font-semibold">{r.convertedLeads}</td>
                              <td className="px-4 py-3">{r.conversionRate}%</td>
                              <td className="px-4 py-3">{r.totalCustomers}</td>
                              <td className="px-4 py-3">{r.completedFollowUps}</td>
                              <td className="px-4 py-3 text-rose-600 font-medium">{r.overdueFollowUps}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {activeTab === 'conversions' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 uppercase font-medium">Total Leads</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {reportData?.summary?.totalLeads ?? 0}
                  </p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 uppercase font-medium">Converted Customers</p>
                  <p className="text-2xl font-bold text-emerald-600 mt-1">
                    {reportData?.summary?.convertedCustomersCount ?? 0}
                  </p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 uppercase font-medium">Conversion Rate</p>
                  <p className="text-2xl font-bold text-blue-600 mt-1">
                    {reportData?.summary?.conversionRate ?? 0}%
                  </p>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                {(reportData?.conversions || []).length === 0 ? (
                  <EmptyState title="No conversions found in this range" />
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-3">Customer</th>
                            <th className="px-4 py-3">Source</th>
                            <th className="px-4 py-3">Owner</th>
                            <th className="px-4 py-3">Converted Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {reportData.conversions.map((c) => (
                            <tr key={c._id}>
                              <td className="px-4 py-3 font-medium">{c.customerName}</td>
                              <td className="px-4 py-3">{c.sourceLead?.leadSource || '—'}</td>
                              <td className="px-4 py-3">{c.assignedSalesExecutive?.name || '—'}</td>
                              <td className="px-4 py-3 text-xs text-slate-500">{formatDate(c.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Pagination meta={meta} onPageChange={(p) => setPage(p)} />
                  </>
                )}
              </div>
            </div>
          )}

          {(activeTab === 'follow-ups' || activeTab === 'overdue-followups') && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              {(reportData?.followUps || []).length === 0 ? (
                <EmptyState title="No follow-ups match your filters" />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-3">Contact</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Executive</th>
                          <th className="px-4 py-3">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reportData.followUps.map((f) => (
                          <tr key={f._id} className={f.isOverdue ? 'bg-rose-50/40' : ''}>
                            <td className="px-4 py-3 font-medium">
                              {f.leadId?.customerName || f.customerId?.customerName || '—'}
                            </td>
                            <td className="px-4 py-3">{f.followUpType}</td>
                            <td className="px-4 py-3">
                              {formatDate(f.followUpDate)}
                              {f.isOverdue && (
                                <span className="ml-1.5 text-xs font-semibold text-rose-600">
                                  (Overdue)
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge value={f.followUpStatus} />
                            </td>
                            <td className="px-4 py-3">{f.assignedSalesExecutive?.name || '—'}</td>
                            <td className="px-4 py-3 max-w-xs truncate">{f.discussionNotes}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination meta={meta} onPageChange={(p) => setPage(p)} />
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ReportsPage;
