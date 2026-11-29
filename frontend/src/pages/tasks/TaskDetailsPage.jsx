import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, User, CheckSquare } from 'lucide-react';
import { toast } from 'sonner';
import taskService from '../../services/taskService';
import { useAuth } from '../../context/AuthContext';
import { TASK_STATUSES, getRolePrefix } from '../../utils/constants';
import { extractErrorMessage, formatDate, formatDateTime } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';

const TaskDetailsPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const rolePrefix = getRolePrefix(user?.role);

  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadTask = useCallback(async () => {
    setLoading(true);
    try {
      const res = await taskService.getTaskById(id);
      setTask(res.data);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load task details'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTask();
  }, [loadTask]);

  const handleStatusChange = async (newStatus) => {
    if (!task) return;
    setUpdatingStatus(true);
    try {
      const res = await taskService.updateTaskStatus(task._id, newStatus);
      setTask(res.data);
      toast.success(`Task status updated to ${newStatus}`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update task status'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading task details..." />
      </div>
    );
  }

  if (!task) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
        <p className="text-sm text-slate-600">Task not found or access denied.</p>
        <Link
          to={`${rolePrefix}/tasks`}
          className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600 font-medium"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Tasks
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <Link
        to={`${rolePrefix}/tasks`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Tasks
      </Link>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-blue-50 text-blue-600 mt-0.5">
              <CheckSquare className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">{task.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Created {formatDateTime(task.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge value={task.priority} />
            <select
              value={task.status}
              disabled={updatingStatus}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
            >
              {TASK_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="p-3.5 rounded-lg bg-slate-50 flex items-center gap-3">
            <User className="w-4 h-4 text-blue-600" />
            <div>
              <p className="text-xs text-slate-500">Assigned To</p>
              <p className="font-medium text-slate-900">{task.assignedTo?.name || '—'}</p>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 flex items-center gap-3">
            <User className="w-4 h-4 text-indigo-600" />
            <div>
              <p className="text-xs text-slate-500">Assigned By</p>
              <p className="font-medium text-slate-900">{task.assignedBy?.name || '—'}</p>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 flex items-center gap-3">
            <Calendar className="w-4 h-4 text-amber-600" />
            <div>
              <p className="text-xs text-slate-500">Due Date</p>
              <p className="font-medium text-slate-900">
                {task.dueDate ? formatDate(task.dueDate) : 'No due date'}
              </p>
            </div>
          </div>
        </div>

        {(task.leadId || task.customerId) && (
          <div className="flex flex-wrap gap-3 text-xs">
            {task.leadId && (
              <Link
                to={`${rolePrefix}/leads/${task.leadId._id}`}
                className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-medium"
              >
                Lead: {task.leadId.customerName}
              </Link>
            )}
            {task.customerId && (
              <Link
                to={`${rolePrefix}/customers/${task.customerId._id}`}
                className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium"
              >
                Customer: {task.customerId.customerName}
              </Link>
            )}
          </div>
        )}

        <div>
          <h3 className="text-xs font-semibold uppercase text-slate-500 mb-1">Description</h3>
          <p className="text-sm text-slate-800 whitespace-pre-line bg-slate-50 p-4 rounded-lg border border-slate-200">
            {task.description || 'No description provided.'}
          </p>
        </div>
      </div>
    </div>
  );
};

export default TaskDetailsPage;
