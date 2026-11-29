import { useEffect, useState } from 'react';
import { Mail, Shield, Calendar, Clock, Hash, LogOut, Lock, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import authService from '../../services/authService';
import { ROLE_LABELS } from '../../utils/constants';
import { extractErrorMessage, formatDateTime } from '../../utils/formatters';
import UserAvatar from '../../components/common/UserAvatar';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import ProfileImageManager from '../../components/common/ProfileImageManager';

const MyProfilePage = () => {
  const { user: contextUser, logout, updateUserSession } = useAuth();
  const [profile, setProfile] = useState(contextUser);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState('');

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const res = await authService.getProfile();
      if (res.success && res.data) {
        setProfile(res.data);
        updateUserSession({ profileImage: res.data.profileImage || '' });
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to refresh profile'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  if (loading && !profile) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading your profile..." />
      </div>
    );
  }

  const displayUser = profile || contextUser;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Profile</h2>
          <p className="text-sm text-slate-500">
            View your personal account details, role assignment, and session status
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchProfile}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </div>

      {/* Profile Header Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="h-20 bg-gradient-to-r from-slate-900 via-blue-950 to-blue-800" />
        <div className="px-6 py-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <UserAvatar
                name={displayUser?.name}
                role={displayUser?.role}
                src={previewUrl || displayUser?.profileImage || ''}
                size="xl"
                className="-mt-14 ring-4 ring-white shadow-md"
              />
              <div className="min-w-0">
                <h3 className="text-xl font-bold text-slate-900 truncate">
                  {displayUser?.name || '—'}
                </h3>
                <p className="text-sm text-slate-500 truncate">{displayUser?.email || '—'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              {displayUser?.userCode && (
                <span className="font-mono text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  {displayUser.userCode}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                <Shield className="w-3.5 h-3.5" />
                {ROLE_LABELS[displayUser?.role] || displayUser?.role}
              </span>
              <StatusBadge value={displayUser?.isActive ? 'Active' : 'Inactive'} />
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-100">
            <ProfileImageManager
              currentImage={displayUser?.profileImage || ''}
              onPreviewChange={setPreviewUrl}
              onImageUpdated={(nextUrl) =>
                setProfile((prev) => (prev ? { ...prev, profileImage: nextUrl } : prev))
              }
            />
          </div>
        </div>
      </div>

      {/* Personal & Account Information Grids */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-200">
            Personal Information
          </h4>
          <div className="space-y-3.5 text-sm">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <Hash className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500">User ID</p>
                <p className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                  {displayUser?.userCode || '—'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Full Name</p>
                <p className="font-medium text-slate-900">{displayUser?.name || '—'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500">Email Address</p>
                <p className="font-medium text-slate-900 break-all">{displayUser?.email || '—'}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-200">
            Account Information
          </h4>
          <div className="space-y-3.5 text-sm">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Role & Status</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-medium text-slate-900">
                    {ROLE_LABELS[displayUser?.role] || displayUser?.role}
                  </span>
                  <StatusBadge value={displayUser?.isActive ? 'Active' : 'Inactive'} />
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Account Created</p>
                <p className="font-medium text-slate-900">
                  {formatDateTime(displayUser?.createdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Last Updated</p>
                <p className="font-medium text-slate-900">
                  {formatDateTime(displayUser?.updatedAt)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Read-only Security Notice */}
      <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 flex items-start gap-3 text-sm text-slate-600">
        <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <p>
          Profile fields, role permissions, and password credentials are read-only here. Contact your
          system administrator if your account details or role require updates.
        </p>
      </div>
    </div>
  );
};

export default MyProfilePage;
