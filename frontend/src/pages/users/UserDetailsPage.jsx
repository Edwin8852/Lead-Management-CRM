import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Mail,
  Shield,
  Calendar,
  Clock,
  Hash,
  Target,
  TrendingUp,
  CheckCircle2,
  ClipboardList,
  AlertCircle,
  UserCheck,
  Phone,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import userService from '../../services/userService';
import reportService from '../../services/reportService';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS, ROLES } from '../../utils/constants';
import { extractErrorMessage, formatDate, formatDateTime } from '../../utils/formatters';
import UserAvatar from '../../components/common/UserAvatar';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import ConfirmDialog from '../../components/common/ConfirmDialog';

const UserDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;
  const isManager = user?.role === ROLES.MANAGER;
  const backPath = isManager ? '/manager/team' : '/admin/users';
  const backLabel = isManager ? 'Back to Sales Team' : 'Back to Users';

  const [userDoc, setUserDoc] = useState(null);
  const [performance, setPerformance] = useState(null);
  const [qualifiedCount, setQualifiedCount] = useState(null);
  const [perfUnavailableReason, setPerfUnavailableReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadUserProfile = useCallback(async () => {
    setLoading(true);
    setPerformance(null);
    setQualifiedCount(null);
    setPerfUnavailableReason('');

    try {
      const userRes = await userService.getUserById(id);
      const doc = userRes.data;
      setUserDoc(doc);

      if (doc && doc.role !== ROLES.ADMIN) {
        try {
          const [perfRes, statusRes] = await Promise.all([
            reportService.getSalesPerformanceReport({ executive: id }),
            reportService.getLeadStatusReport({ executive: id })
          ]);
          const perfList = perfRes.data || [];
          const matched = perfList.find((p) => String(p.executiveId) === String(id)) || perfList[0];
          if (matched) {
            setPerformance(matched);
          } else {
            setPerfUnavailableReason('No performance metrics recorded for this user yet.');
          }

          const statusRows = statusRes.data?.report || [];
          const qCount = statusRows
            .filter((r) => r.status === 'Qualified' || r.status === 'Interested')
            .reduce((sum, r) => sum + (r.count || 0), 0);
          setQualifiedCount(qCount);
        } catch {
          setPerfUnavailableReason('Performance metrics could not be retrieved from reports API.');
        }
      } else if (doc?.role === ROLES.ADMIN) {
        setPerfUnavailableReason(
          'Individual sales performance metrics are not tracked for the System Administrator role.'
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load user details'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadUserProfile();
  }, [loadUserProfile]);

  if (loading) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading user profile..." />
      </div>
    );
  }

  if (!userDoc) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center max-w-2xl">
        <p className="text-sm text-slate-600">User not found or outside your authorized access.</p>
        <Link
          to={backPath}
          className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600 font-medium"
        >
          <ArrowLeft className="w-4 h-4" /> {backLabel}
        </Link>
      </div>
    );
  }

  const handleDeleteUser = async () => {
    if (!userDoc) return;
    setDeleting(true);
    try {
      await userService.deleteUser(userDoc._id);
      toast.success(`User ${userDoc.name} deleted permanently`);
      setConfirmDeleteOpen(false);
      navigate('/admin/users');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete user'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="w-4 h-4" /> {backLabel}
        </Link>
        {isAdmin && userDoc.role !== ROLES.ADMIN && (
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete User
          </button>
        )}
      </div>

      {/* Profile Header */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="h-20 bg-gradient-to-r from-slate-900 via-slate-800 to-blue-900" />
        <div className="px-6 py-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <UserAvatar
                name={userDoc.name}
                role={userDoc.role}
                src={userDoc.profileImage}
                size="xl"
                className="-mt-14 ring-4 ring-white shadow-md"
              />
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-slate-900 truncate">{userDoc.name}</h2>
                <p className="text-sm text-slate-500 truncate">{userDoc.email}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              {userDoc.userCode && (
                <span className="font-mono text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  {userDoc.userCode}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                <Shield className="w-3.5 h-3.5" />
                {ROLE_LABELS[userDoc.role] || userDoc.role}
              </span>
              <StatusBadge value={userDoc.isActive ? 'Active' : 'Inactive'} />
              <span className="text-xs text-slate-500">
                Joined {formatDate(userDoc.createdAt)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Account Information */}
        <div className="lg:col-span-1 bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-6 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-200">
            Account Information
          </h3>
          <div className="space-y-4 pt-4 text-sm flex-1">
            <div className="flex items-start gap-3">
              <Hash className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-slate-500">User ID</p>
                <p className="font-mono text-sm font-semibold text-slate-900">
                  {userDoc.userCode || '—'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Shield className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-500">Full Name</p>
                <p className="font-medium text-slate-900">{userDoc.name}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-slate-500">Email</p>
                <p className="font-medium text-slate-900 break-all">{userDoc.email}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-500">Phone</p>
                <p className="font-medium text-slate-900">{userDoc.phoneNumber || '—'}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Shield className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-500">Role & Status</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-medium text-slate-900">
                    {ROLE_LABELS[userDoc.role] || userDoc.role}
                  </span>
                  <StatusBadge value={userDoc.isActive ? 'Active' : 'Inactive'} />
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Calendar className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-500">Created Date</p>
                <p className="font-medium text-slate-900">{formatDateTime(userDoc.createdAt)}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-500">Last Updated</p>
                <p className="font-medium text-slate-900">{formatDateTime(userDoc.updatedAt)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Performance Information */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Performance Information</h3>
            {performance && (
              <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                {performance.conversionRate}% Conversion Rate
              </span>
            )}
          </div>

          {performance ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 pt-4 flex-1">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-slate-500">
                  <span className="text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap">
                    Assigned Leads
                  </span>
                  <Target className="w-4 h-4 text-blue-600 shrink-0" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">{performance.totalLeads}</p>
                <p className="text-xs text-slate-500 mt-1">{performance.activeLeads} active</p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-slate-500">
                  <span className="text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap">
                    Qualified Leads
                  </span>
                  <TrendingUp className="w-4 h-4 text-purple-600 shrink-0" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {qualifiedCount !== null ? qualifiedCount : '—'}
                </p>
                <p className="text-xs text-slate-500 mt-1">Qualified & Interested</p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-slate-500">
                  <span className="text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap">
                    Converted Leads
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                </div>
                <p className="text-2xl font-bold text-emerald-700 mt-2">
                  {performance.convertedLeads}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {performance.conversionRate}% conversion
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-slate-500">
                  <span className="text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap">
                    Total Customers
                  </span>
                  <UserCheck className="w-4 h-4 text-sky-600 shrink-0" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {performance.totalCustomers}
                </p>
                <p className="text-xs text-slate-500 mt-1">Converted accounts</p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-slate-500">
                  <span className="text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap">
                    Pending Follow-ups
                  </span>
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {performance.pendingFollowUps}
                </p>
                <p className="text-xs text-rose-600 mt-1">
                  {performance.overdueFollowUps} overdue
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-slate-500">
                  <span className="text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap">
                    Completed Follow-ups
                  </span>
                  <ClipboardList className="w-4 h-4 text-indigo-600 shrink-0" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {performance.completedFollowUps}
                </p>
                <p className="text-xs text-slate-500 mt-1">Logged interactions</p>
              </div>
            </div>
          ) : (
            <div className="mt-4 p-6 rounded-xl bg-slate-50 border border-slate-200 border-dashed flex items-start gap-3 text-sm text-slate-600">
              <AlertCircle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-800">Performance Metrics Unavailable</p>
                <p className="text-xs text-slate-500 mt-1">
                  {perfUnavailableReason || 'No performance statistics are available for this account.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteUser}
        loading={deleting}
        title="Delete User"
        message={`Are you sure you want to permanently delete ${userDoc.name} (${userDoc.userCode || userDoc.email})? This action cannot be undone.`}
        confirmLabel="Delete User"
        variant="danger"
      />
    </div>
  );
};

export default UserDetailsPage;
