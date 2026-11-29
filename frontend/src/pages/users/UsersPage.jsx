import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus, Search, Edit2, Eye, Power, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import userService from '../../services/userService';
import { ROLE_LABELS, ROLES } from '../../utils/constants';
import { extractErrorMessage, formatDate } from '../../utils/formatters';
import UserAvatar from '../../components/common/UserAvatar';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';

const editUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().min(1, 'Email is required').email('Valid email required'),
  phoneNumber: z.string().trim().max(30).optional().or(z.literal('')),
  role: z.enum(['manager', 'sales_executive']).optional(),
  managerId: z.string().optional().or(z.literal('')),
  isActive: z.boolean()
});

const PAGE_SIZE = 10;

const UsersPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialRoleParam = searchParams.get('role') || '';

  const [users, setUsers] = useState([]);
  const [managers, setManagers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState(initialRoleParam);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [editingUser, setEditingUser] = useState(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Sync roleFilter when sidebar sub-links change query param
  useEffect(() => {
    const paramRole = searchParams.get('role') || '';
    setRoleFilter(paramRole);
    setPage(1);
  }, [searchParams]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (roleFilter) params.role = roleFilter;
      if (statusFilter !== '') params.isActive = statusFilter;

      const res = await userService.getUsers(params);
      setUsers(res.data?.users || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load users'));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(loadUsers, 220);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  useEffect(() => {
    userService
      .getUsers({ role: 'manager', isActive: 'true' })
      .then((res) => setManagers(res.data?.users || []))
      .catch(() => { });
  }, []);

  const paginationMeta = useMemo(() => {
    const totalRecords = users.length;
    const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    return {
      totalRecords,
      currentPage: safePage,
      totalPages,
      limit: PAGE_SIZE
    };
  }, [users.length, page]);

  const paginatedUsers = useMemo(() => {
    const start = (paginationMeta.currentPage - 1) * PAGE_SIZE;
    return users.slice(start, start + PAGE_SIZE);
  }, [users, paginationMeta.currentPage]);

  const handleRoleTab = (roleValue) => {
    setRoleFilter(roleValue);
    setPage(1);
    if (roleValue) {
      setSearchParams({ role: roleValue });
    } else {
      setSearchParams({});
    }
  };

  const editForm = useForm({
    resolver: zodResolver(editUserSchema)
  });

  const openEditModal = (u) => {
    setEditingUser(u);
    editForm.reset({
      name: u.name,
      email: u.email,
      phoneNumber: u.phoneNumber || '',
      role: u.role === ROLES.ADMIN ? undefined : u.role,
      managerId: u.managerId?._id || u.managerId || '',
      isActive: Boolean(u.isActive)
    });
  };

  const editedRole = editForm.watch('role');

  const handleEditUser = async (values) => {
    if (!editingUser) return;
    try {
      const payload = {
        name: values.name,
        email: values.email,
        phoneNumber: values.phoneNumber || '',
        isActive: values.isActive
      };
      if (editingUser.role !== ROLES.ADMIN && values.role) {
        payload.role = values.role;
        payload.managerId = values.role === 'sales_executive' ? values.managerId || null : null;
      }
      await userService.updateUser(editingUser._id, payload);
      toast.success('User updated successfully');
      setEditingUser(null);
      loadUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update user'));
    }
  };

  const handleToggleActive = async () => {
    if (!confirmDeactivate) return;
    setActionLoading(true);
    try {
      if (confirmDeactivate.isActive) {
        await userService.deactivateUser(confirmDeactivate._id);
        toast.success('User deactivated successfully');
      } else {
        await userService.updateUser(confirmDeactivate._id, { isActive: true });
        toast.success('User activated successfully');
      }
      setConfirmDeactivate(null);
      loadUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update user status'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!confirmDelete) return;
    setActionLoading(true);
    try {
      await userService.deleteUser(confirmDelete._id);
      toast.success(`User ${confirmDelete.name} deleted permanently`);
      setConfirmDelete(null);
      if (paginatedUsers.length === 1 && paginationMeta.currentPage > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      } else {
        loadUsers();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete user'));
    } finally {
      setActionLoading(false);
    }
  };

  const pageHeading =
    roleFilter === 'manager'
      ? 'Managers'
      : roleFilter === 'sales_executive'
        ? 'Sales Executives'
        : 'All Users';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{pageHeading}</h2>
          <p className="text-sm text-slate-500">
            Manage team accounts, inspect individual profiles, and control active access
          </p>
        </div>
        <Link
          to="/admin/users/create"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          Add New User
        </Link>
      </div>

      {/* Role Filter Pills */}
      <div className="flex items-center gap-2 flex-wrap">
        {[
          { value: '', label: 'All Users' },
          { value: 'manager', label: 'Managers' },
          { value: 'sales_executive', label: 'Sales Executives' },
          { value: 'admin', label: 'Administrator' }
        ].map((tab) => (
          <button
            key={tab.value || 'all'}
            type="button"
            onClick={() => handleRoleTab(tab.value)}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${roleFilter === tab.value
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Filter Controls */}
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
            placeholder="Search by User ID (e.g. USR-0001), name, or email..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => handleRoleTab(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
        >
          <option value="">All Roles</option>
          <option value="admin">Administrator</option>
          <option value="manager">Sales Manager</option>
          <option value="sales_executive">Sales Executive</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
        >
          <option value="">All Statuses</option>
          <option value="true">Active Only</option>
          <option value="false">Inactive Only</option>
        </select>
      </div>

      {/* Users Table */}
      {loading ? (
        <div className="py-16 bg-white rounded-xl border border-slate-200">
          <Spinner label="Loading users..." />
        </div>
      ) : paginatedUsers.length === 0 ? (
        <EmptyState
          title="No users found"
          description="Try clearing filters or add a new Manager or Sales Executive."
          action={
            <Link
              to="/admin/users/create"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
            >
              <UserPlus className="w-4 h-4" />
              Add New User
            </Link>
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">User ID</th>
                  <th className="px-5 py-3 font-semibold">User</th>
                  <th className="px-5 py-3 font-semibold">Email</th>
                  <th className="px-5 py-3 font-semibold">Role</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Created Date</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedUsers.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Link
                        to={`/admin/users/${u._id}`}
                        className="font-mono text-xs font-semibold px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 border border-slate-200 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                      >
                        {u.userCode || '—'}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <Link to={`/admin/users/${u._id}`} className="flex items-center gap-3 group">
                        <UserAvatar name={u.name} role={u.role} src={u.profileImage} size="sm" />
                        <span className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                          {u.name}
                        </span>
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      <p>{u.email}</p>
                      {u.phoneNumber && <p className="text-xs text-slate-400">{u.phoneNumber}</p>}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 border border-slate-200">
                        {u.role === ROLES.ADMIN && <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />}
                        {ROLE_LABELS[u.role] || u.role}
                      </span>
                      {u.role === ROLES.SALES_EXECUTIVE && u.managerId?.name && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          Mgr: {u.managerId.name}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge value={u.isActive ? 'Active' : 'Inactive'} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 text-xs">{formatDate(u.createdAt)}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/admin/users/${u._id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 transition-colors"
                          title="View Profile"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">View</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                          title="Edit User"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {u.role !== ROLES.ADMIN && (
                          <>
                            <button
                              type="button"
                              onClick={() => setConfirmDeactivate(u)}
                              className={`p-1.5 rounded-lg transition-colors ${u.isActive
                                ? 'text-slate-500 hover:text-amber-600 hover:bg-amber-50'
                                : 'text-slate-500 hover:text-emerald-600 hover:bg-emerald-50'
                                }`}
                              title={u.isActive ? 'Deactivate User' : 'Activate User'}
                            >
                              <Power className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(u)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Delete User"
                              aria-label={`Delete ${u.name}`}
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
          <Pagination meta={paginationMeta} onPageChange={(newPage) => setPage(newPage)} />
        </div>
      )}

      {/* Edit User Modal */}
      <Modal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="Edit User"
        subtitle={
          editingUser
            ? `${editingUser.userCode ? `${editingUser.userCode} · ` : ''}${editingUser.email}`
            : ''
        }
      >
        <form onSubmit={editForm.handleSubmit(handleEditUser)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              {...editForm.register('name')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
            {editForm.formState.errors.name && (
              <p className="mt-1 text-xs text-rose-600">{editForm.formState.errors.name.message}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              {...editForm.register('email')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
            {editForm.formState.errors.email && (
              <p className="mt-1 text-xs text-rose-600">{editForm.formState.errors.email.message}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Phone Number</label>
            <input
              type="text"
              {...editForm.register('phoneNumber')}
              placeholder="+1 555 234 5678"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          {editingUser?.role !== ROLES.ADMIN && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
              <select
                {...editForm.register('role')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="sales_executive">Sales Executive</option>
                <option value="manager">Sales Manager</option>
              </select>
            </div>
          )}
          {editingUser?.role !== ROLES.ADMIN && editedRole === 'sales_executive' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Reporting Manager
              </label>
              <select
                {...editForm.register('managerId')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Unassigned --</option>
                {managers.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.userCode ? `${m.userCode} - ` : ''}
                    {m.name} ({m.email})
                  </option>
                ))}
              </select>
            </div>
          )}
          {editingUser?.role !== ROLES.ADMIN && (
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" {...editForm.register('isActive')} className="w-4 h-4 rounded" />
              Account Active
            </label>
          )}
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editForm.formState.isSubmitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
            >
              {editForm.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Deactivate / Activate Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(confirmDeactivate)}
        onClose={() => setConfirmDeactivate(null)}
        onConfirm={handleToggleActive}
        loading={actionLoading}
        title={confirmDeactivate?.isActive ? 'Deactivate User' : 'Activate User'}
        message={
          confirmDeactivate?.isActive
            ? `Are you sure you want to deactivate ${confirmDeactivate?.name}? They will no longer be able to sign in.`
            : `Reactivate account for ${confirmDeactivate?.name}?`
        }
        confirmLabel={confirmDeactivate?.isActive ? 'Deactivate' : 'Activate'}
        variant={confirmDeactivate?.isActive ? 'danger' : 'primary'}
      />

      {/* Delete User Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={handleDeleteUser}
        loading={actionLoading}
        title="Delete User"
        message={
          confirmDelete
            ? `Are you sure you want to permanently delete ${confirmDelete.name} (${confirmDelete.userCode || confirmDelete.email})? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete User"
        variant="danger"
      />
    </div>
  );
};

export default UsersPage;
