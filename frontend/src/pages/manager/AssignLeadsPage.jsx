import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { UserCheck, Search, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import leadService from '../../services/leadService';
import userService from '../../services/userService';
import { LEAD_STATUS } from '../../utils/constants';
import { extractErrorMessage, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';

const AssignLeadsPage = () => {
  const [leads, setLeads] = useState([]);
  const [teamAssignees, setTeamAssignees] = useState([]);
  const [selectedAssignees, setSelectedAssignees] = useState({});
  const [assigningId, setAssigningId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 10 };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;

      const [leadsRes, teamRes] = await Promise.all([
        leadService.getLeads(params),
        userService.getUsers({ scope: 'assignable', isActive: 'true' })
      ]);

      const fetchedLeads = leadsRes.data || [];
      setLeads(fetchedLeads);
      setMeta(leadsRes.meta || null);
      setTeamAssignees(teamRes.data?.users || []);

      const initial = {};
      fetchedLeads.forEach((l) => {
        initial[l._id] = l.assignedSalesExecutive?._id || '';
      });
      setSelectedAssignees(initial);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load team leads for assignment'));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(loadData, 200);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleAssign = async (leadId) => {
    const targetId = selectedAssignees[leadId];
    if (!targetId) {
      toast.error('Please select a team member to assign this lead');
      return;
    }
    setAssigningId(leadId);
    try {
      await leadService.assignLead(leadId, targetId);
      toast.success('Lead assigned to team member');
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to assign lead'));
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Assign Team Leads</h2>
          <p className="text-sm text-slate-500">
            Distribute and reassign leads strictly within your authorized sales team
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search leads by name, company, or phone..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          {LEAD_STATUS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Loading assignable leads..." />
        </div>
      ) : leads.length === 0 ? (
        <EmptyState
          title="No team leads available"
          description="Create a team lead or clear your filters to assign leads."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Lead</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Current Assignee</th>
                  <th className="px-5 py-3 font-semibold">Created</th>
                  <th className="px-5 py-3 font-semibold">Assign To Team Member</th>
                  <th className="px-5 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => (
                  <tr key={lead._id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/manager/leads/${lead._id}`}
                        className="font-semibold text-slate-900 hover:text-blue-600 block"
                      >
                        {lead.customerName}
                      </Link>
                      <span className="text-xs text-slate-500">
                        {lead.companyName || lead.phoneNumber}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge value={lead.leadStatus} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      {lead.assignedSalesExecutive ? (
                        <span className="font-medium text-slate-800">
                          {lead.assignedSalesExecutive.name}
                        </span>
                      ) : (
                        <span className="text-amber-600 font-medium">Unassigned</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {formatDate(lead.createdAt)}
                    </td>
                    <td className="px-5 py-3.5">
                      <select
                        value={selectedAssignees[lead._id] || ''}
                        onChange={(e) =>
                          setSelectedAssignees((prev) => ({ ...prev, [lead._id]: e.target.value }))
                        }
                        className="w-full min-w-[165px] max-w-[230px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- Select Team Member --</option>
                        {teamAssignees.map((u) => (
                          <option key={u._id} value={u._id}>
                            {u.userCode ? `${u.userCode} - ` : ''}
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleAssign(lead._id)}
                        disabled={assigningId === lead._id || !selectedAssignees[lead._id]}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        {assigningId === lead._id ? 'Saving...' : 'Assign'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPageChange={(newPage) => setPage(newPage)} />
        </div>
      )}
    </div>
  );
};

export default AssignLeadsPage;
