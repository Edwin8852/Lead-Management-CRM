import { useEffect, useState, useCallback } from 'react';
import { CalendarClock, Plus, Play, Trash2, Power, Edit2 } from 'lucide-react';
import { toast } from 'sonner';
import emailReportService from '../../../services/emailReportService';
import userService from '../../../services/userService';
import { ROLE_LABELS } from '../../../utils/constants';
import { extractErrorMessage, formatDateTime } from '../../../utils/formatters';
import Spinner from '../../../components/common/Spinner';
import EmptyState from '../../../components/common/EmptyState';
import Modal from '../../../components/common/Modal';
import ConfirmDialog from '../../../components/common/ConfirmDialog';

const REPORT_TYPES = [
  'Overall CRM Report',
  'Lead Status Report',
  'Lead Source Report',
  'Sales Performance Report',
  'Lead Conversion Report',
  'Follow-up Report',
  'Overdue Follow-up Report'
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const ScheduledReportsPage = () => {
  const [schedules, setSchedules] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [runningId, setRunningId] = useState(null);

  const [form, setForm] = useState({
    name: '',
    reportType: 'Overall CRM Report',
    fileFormat: 'PDF',
    recipientUserId: '',
    frequency: 'Daily',
    deliveryTime: '09:00',
    dayOfWeek: 1,
    dayOfMonth: 1,
    enabled: true
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [schedRes, userRes] = await Promise.all([
        emailReportService.getSchedules(),
        userService.getUsers({ isActive: 'true' })
      ]);
      setSchedules(schedRes.data || []);
      setUsers(userRes.data?.users || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load scheduled reports'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingSchedule(null);
    setForm({
      name: '',
      reportType: 'Overall CRM Report',
      fileFormat: 'PDF',
      recipientUserId: users[0]?._id || '',
      frequency: 'Daily',
      deliveryTime: '09:00',
      dayOfWeek: 1,
      dayOfMonth: 1,
      enabled: true
    });
    setModalOpen(true);
  };

  const openEditModal = (s) => {
    setEditingSchedule(s);
    setForm({
      name: s.name || '',
      reportType: s.reportType,
      fileFormat: s.fileFormat || 'PDF',
      recipientUserId: s.recipientUser?._id || s.recipientUser || '',
      frequency: s.frequency,
      deliveryTime: s.deliveryTime || '09:00',
      dayOfWeek: s.dayOfWeek ?? 1,
      dayOfMonth: s.dayOfMonth ?? 1,
      enabled: Boolean(s.enabled)
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.recipientUserId) {
      toast.error('Please select a CRM recipient');
      return;
    }
    setSubmitting(true);
    try {
      if (editingSchedule) {
        await emailReportService.updateSchedule(editingSchedule._id, form);
        toast.success('Scheduled report updated');
      } else {
        await emailReportService.createSchedule(form);
        toast.success('Scheduled report created');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save schedule'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (s) => {
    try {
      await emailReportService.toggleSchedule(s._id);
      toast.success(`Schedule ${s.enabled ? 'disabled' : 'enabled'}`);
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to toggle schedule'));
    }
  };

  const handleRunNow = async (s) => {
    setRunningId(s._id);
    try {
      await emailReportService.runScheduleNow(s._id);
      toast.success(`Report delivered to ${s.recipientEmail}`);
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to execute schedule'));
    } finally {
      setRunningId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await emailReportService.deleteSchedule(deleteTarget._id);
      toast.success('Scheduled report removed');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete schedule'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Scheduled Reports</h2>
          <p className="text-sm text-slate-500">
            Automate Daily, Weekly, or Monthly RBAC-scoped CRM report deliveries
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Schedule
        </button>
      </div>

      {loading ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Loading scheduled reports..." />
        </div>
      ) : schedules.length === 0 ? (
        <EmptyState
          title="No scheduled reports configured"
          description="Create an automated Daily, Weekly, or Monthly report schedule for any team member."
          icon={CalendarClock}
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              Create First Schedule
            </button>
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Report Type</th>
                  <th className="px-5 py-3 font-semibold">Recipient</th>
                  <th className="px-5 py-3 font-semibold">Schedule</th>
                  <th className="px-5 py-3 font-semibold">Format</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Last Run</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{s.reportType}</p>
                      {s.name && <p className="text-xs text-slate-500">{s.name}</p>}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">
                        {s.recipientUser?.name || 'User'}{' '}
                        <span className="font-mono text-xs text-slate-500">
                          {s.recipientUser?.userCode ? `(${s.recipientUser.userCode})` : ''}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {s.recipientEmail} · {ROLE_LABELS[s.recipientUser?.role] || ''}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-700">
                      <span className="font-semibold">{s.frequency}</span> at {s.deliveryTime}
                      {s.frequency === 'Weekly' && (
                        <span className="block text-slate-500">{WEEKDAYS[s.dayOfWeek ?? 1]}</span>
                      )}
                      {s.frequency === 'Monthly' && (
                        <span className="block text-slate-500">Day {s.dayOfMonth ?? 1}</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                        {s.fileFormat}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${s.enabled
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                      >
                        {s.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {s.lastRunAt ? (
                        <>
                          <span>{formatDateTime(s.lastRunAt)}</span>
                          {s.lastStatus && (
                            <span
                              className={`block font-medium ${s.lastStatus === 'Sent' ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                            >
                              {s.lastStatus}
                            </span>
                          )}
                        </>
                      ) : (
                        'Not yet run'
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleRunNow(s)}
                          disabled={runningId === s._id}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                          title="Run Schedule Now"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(s)}
                          className={`p-1.5 rounded-lg ${s.enabled
                            ? 'text-slate-500 hover:text-amber-600 hover:bg-amber-50'
                            : 'text-slate-500 hover:text-emerald-600 hover:bg-emerald-50'
                            }`}
                          title={s.enabled ? 'Disable Schedule' : 'Enable Schedule'}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="Edit Schedule"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete Schedule"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create/Edit Schedule Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingSchedule ? 'Edit Scheduled Report' : 'New Scheduled Report'}
        subtitle="Reports automatically scope to the selected CRM recipient's role permissions"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Schedule Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Morning Pipeline Summary"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Report Type</label>
              <select
                value={form.reportType}
                onChange={(e) => setForm((p) => ({ ...p, reportType: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {REPORT_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">File Format</label>
              <select
                value={form.fileFormat}
                onChange={(e) => setForm((p) => ({ ...p, fileFormat: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="PDF">PDF</option>
                <option value="Excel">Excel</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">CRM Recipient</label>
            <select
              value={form.recipientUserId}
              onChange={(e) => setForm((p) => ({ ...p, recipientUserId: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Select Recipient --</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.userCode} - {u.name} ({ROLE_LABELS[u.role] || u.role}) · {u.email}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Frequency</label>
              <select
                value={form.frequency}
                onChange={(e) => setForm((p) => ({ ...p, frequency: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Delivery Time (24h)
              </label>
              <input
                type="time"
                value={form.deliveryTime}
                onChange={(e) => setForm((p) => ({ ...p, deliveryTime: e.target.value }))}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {form.frequency === 'Weekly' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Day of Week</label>
              <select
                value={form.dayOfWeek}
                onChange={(e) => setForm((p) => ({ ...p, dayOfWeek: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {WEEKDAYS.map((day, idx) => (
                  <option key={day} value={idx}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
          )}

          {form.frequency === 'Monthly' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Day of Month (1–28)
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={form.dayOfMonth}
                onChange={(e) => setForm((p) => ({ ...p, dayOfMonth: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
              className="w-4 h-4 rounded"
            />
            Schedule Enabled
          </label>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Schedule'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Scheduled Report"
        message={`Delete automated schedule "${deleteTarget?.name || deleteTarget?.reportType}"?`}
        confirmLabel="Delete"
      />
    </div>
  );
};

export default ScheduledReportsPage;

