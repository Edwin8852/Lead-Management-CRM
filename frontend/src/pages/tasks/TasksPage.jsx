import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Eye, Edit2, Trash2, CheckSquare } from 'lucide-react';
import { toast } from 'sonner';
import taskService from '../../services/taskService';
import userService from '../../services/userService';
import leadService from '../../services/leadService';
import customerService from '../../services/customerService';
import { useAuth } from '../../context/AuthContext';
import { TASK_PRIORITIES, TASK_STATUSES, ROLES, getRolePrefix } from '../../utils/constants';
import { extractErrorMessage, formatDate, toInputDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';

const EMPTY_FORM = {
  title: '',
  description: '',
  priority: 'Medium',
  status: 'Pending',
  dueDate: '',
  assignedTo: '',
  leadId: '',
  customerId: ''
};

const TasksPage = () => {
  const { user } = useAuth();
  const canManageTeam = user?.role === ROLES.ADMIN || user?.role === ROLES.MANAGER;
  const rolePrefix = getRolePrefix(user?.role);

  const [tasks, setTasks] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  const [assignees, setAssignees] = useState([]);
  const [leads, setLeads] = useState([]);
  const [customers, setCustomers] = useState([]);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!canManageTeam) return;
    const params =
      user?.role === ROLES.MANAGER
        ? { scope: 'assignable', isActive: 'true' }
        : { isActive: 'true' };

    userService
      .getUsers(params)
      .then((res) => {
        const list = (res.data?.users || []).filter((u) =>
          user?.role === ROLES.MANAGER
            ? u.role === ROLES.SALES_EXECUTIVE
            : ['manager', 'sales_executive'].includes(u.role)
        );
        setAssignees(list);
      })
      .catch(() => {});

    leadService.getLeads({ limit: 100 }).then((r) => setLeads(r.data || [])).catch(() => {});
    customerService.getCustomers({ limit: 100 }).then((r) => setCustomers(r.data || [])).catch(() => {});
  }, [canManageTeam, user?.role]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 10 };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;

      const res = await taskService.getTasks(params);
      setTasks(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load tasks'));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, priorityFilter]);

  useEffect(() => {
    const t = setTimeout(loadTasks, 220);
    return () => clearTimeout(t);
  }, [loadTasks]);

  const openCreateModal = () => {
    setEditingTask(null);
    setForm({
      ...EMPTY_FORM,
      assignedTo: assignees[0]?._id || ''
    });
    setModalOpen(true);
  };

  const openEditModal = (t) => {
    setEditingTask(t);
    setForm({
      title: t.title || '',
      description: t.description || '',
      priority: t.priority || 'Medium',
      status: t.status || 'Pending',
      dueDate: toInputDate(t.dueDate),
      assignedTo: t.assignedTo?._id || t.assignedTo || '',
      leadId: t.leadId?._id || t.leadId || '',
      customerId: t.customerId?._id || t.customerId || ''
    });
    setModalOpen(true);
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Task title is required');
      return;
    }
    if (!form.assignedTo) {
      toast.error('Please select a Sales Executive');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        priority: form.priority,
        status: form.status,
        dueDate: form.dueDate || null,
        assignedTo: form.assignedTo,
        ...(form.leadId ? { leadId: form.leadId } : {}),
        ...(form.customerId ? { customerId: form.customerId } : {})
      };

      if (editingTask) {
        await taskService.updateTask(editingTask._id, payload);
        toast.success('Task updated successfully');
      } else {
        await taskService.createTask(payload);
        toast.success('Task created and assigned successfully');
      }
      setModalOpen(false);
      loadTasks();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save task'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId, newStatus) => {
    try {
      await taskService.updateTaskStatus(taskId, newStatus);
      toast.success(`Task marked as ${newStatus}`);
      loadTasks();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update task status'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    try {
      await taskService.deleteTask(deleteTarget._id);
      toast.success('Task deleted successfully');
      setDeleteTarget(null);
      loadTasks();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete task'));
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {user?.role === ROLES.SALES_EXECUTIVE ? 'My Tasks' : 'Task Assignments'}
          </h2>
          <p className="text-sm text-slate-500">
            {user?.role === ROLES.SALES_EXECUTIVE
              ? 'View tasks assigned to you and update progress status'
              : 'Create tasks, assign Sales Executives, and monitor task completion'}
          </p>
        </div>
        {canManageTeam && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Assign New Task
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by task title or description..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Priorities</option>
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Loading tasks..." />
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          title="No tasks found"
          description={
            canManageTeam
              ? 'Assign a task to a Sales Executive to start tracking progress.'
              : 'No tasks have been assigned to you yet.'
          }
          icon={CheckSquare}
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Task</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Assigned To</th>
                  <th className="px-4 py-3 font-semibold">Assigned By</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5 max-w-xs">
                      <Link
                        to={`${rolePrefix}/tasks/${t._id}`}
                        className="font-semibold text-slate-900 hover:text-blue-600 block truncate"
                      >
                        {t.title}
                      </Link>
                      {t.description && (
                        <p className="text-xs text-slate-500 truncate">{t.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={t.priority} />
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={t.status}
                        onChange={(e) => handleStatusChange(t._id, e.target.value)}
                        className="text-xs font-medium px-2 py-1 rounded-md border border-slate-300 bg-white"
                      >
                        {TASK_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      <p className="font-medium">{t.assignedTo?.name || '—'}</p>
                      {t.assignedTo?.userCode && (
                        <p className="text-xs text-slate-400">{t.assignedTo.userCode}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 text-xs">
                      {t.assignedBy?.name || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {t.dueDate ? formatDate(t.dueDate) : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`${rolePrefix}/tasks/${t._id}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="View Task Details"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        {canManageTeam && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(t)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                              title="Edit Task"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(t)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                              title="Delete Task"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPageChange={(newPage) => setPage(newPage)} />
        </div>
      )}

      {canManageTeam && (
        <Modal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editingTask ? 'Edit Task' : 'Assign New Task'}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSaveTask} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Task Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Follow up with Enterprise Lead"
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Assign To <span className="text-rose-500">*</span>
                </label>
                <select
                  value={form.assignedTo}
                  onChange={(e) => setForm((p) => ({ ...p, assignedTo: e.target.value }))}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Select Sales Executive --</option>
                  {assignees.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.userCode ? `${u.userCode} - ` : ''}
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Due Date</label>
                <input
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {TASK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!editingTask && (leads.length > 0 || customers.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {leads.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Related Lead (Optional)
                    </label>
                    <select
                      value={form.leadId}
                      onChange={(e) => setForm((p) => ({ ...p, leadId: e.target.value }))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">None</option>
                      {leads.map((l) => (
                        <option key={l._id} value={l._id}>
                          {l.customerName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {customers.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Related Customer (Optional)
                    </label>
                    <select
                      value={form.customerId}
                      onChange={(e) => setForm((p) => ({ ...p, customerId: e.target.value }))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">None</option>
                      {customers.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.customerName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows="3"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Instructions or expected deliverables..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingTask ? 'Save Changes' : 'Assign Task'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={actionLoading}
        title="Delete Task"
        message={`Are you sure you want to delete task "${deleteTarget?.title}"?`}
        confirmLabel="Delete Task"
      />
    </div>
  );
};

export default TasksPage;
