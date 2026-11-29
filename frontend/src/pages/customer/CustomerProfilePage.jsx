import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Hash,
  User,
  Mail,
  Phone,
  Building,
  MapPin,
  Calendar,
  UserCheck,
  ShieldCheck,
  Lock,
  Copy,
  Check,
  RefreshCw,
  MessageSquare
} from 'lucide-react';
import { toast } from 'sonner';
import customerService from '../../services/customerService';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage, formatDateTime } from '../../utils/formatters';
import UserAvatar from '../../components/common/UserAvatar';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';
import ProfileImageManager from '../../components/common/ProfileImageManager';

const CustomerProfilePage = () => {
  const { user, updateUserSession } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await customerService.getPortalProfile();
      const loaded = res.data?.customer || null;
      setProfile(loaded);
      if (loaded) {
        updateUserSession({ profileImage: loaded.profileImage || '' });
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load profile information'));
    } finally {
      setLoading(false);
    }
  }, [updateUserSession]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleCopyId = async () => {
    const idValue = profile?._id || user?._id;
    if (!idValue) return;
    try {
      await navigator.clipboard.writeText(idValue);
      setCopiedId(true);
      toast.success('Customer ID copied to clipboard');
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      toast.error('Unable to copy Customer ID automatically');
    }
  };

  if (loading && !profile) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading your profile..." />
      </div>
    );
  }

  const customerId = profile?._id || user?._id || '—';
  const rep = profile?.accountManager || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Profile</h2>
          <p className="text-sm text-slate-500">
            Review your registered customer details and assigned representative
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={loadProfile}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/customer/contact?category=Profile%20Correction"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm"
          >
            <MessageSquare className="w-4 h-4" />
            Contact Manager
          </Link>
        </div>
      </div>

      {/* Header Profile Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="h-20 bg-gradient-to-r from-slate-900 via-blue-950 to-emerald-800" />
        <div className="px-6 py-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <UserAvatar
                name={profile?.customerName || user?.name}
                role="customer"
                src={previewUrl || profile?.profileImage || user?.profileImage || ''}
                size="xl"
                className="-mt-14 ring-4 ring-white shadow-md"
              />
              <div className="min-w-0">
                <h3 className="text-xl font-bold text-slate-900 truncate">
                  {profile?.customerName || user?.name || '—'}
                </h3>
                <p className="text-sm text-slate-500 truncate">
                  {profile?.email || user?.email || '—'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <StatusBadge value={profile?.customerStatus || 'Active'} />
              <StatusBadge value={profile?.isPortalActivated ? 'Activated' : 'Pending'} />
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-100">
            <ProfileImageManager
              currentImage={profile?.profileImage || user?.profileImage || ''}
              onPreviewChange={setPreviewUrl}
              onImageUpdated={(nextUrl) =>
                setProfile((prev) => (prev ? { ...prev, profileImage: nextUrl } : prev))
              }
            />
          </div>
        </div>
      </div>

      {/* Registered Account Information */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-200">
            Registered Details
          </h4>
          <div className="space-y-3.5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                  <Hash className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Customer ID</p>
                  <p className="font-mono text-xs font-semibold text-slate-900 break-all mt-0.5">
                    {customerId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyId}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 shrink-0"
              >
                {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Full Name</p>
                <p className="font-medium text-slate-900">{profile?.customerName || '—'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500">Email</p>
                <p className="font-medium text-slate-900 break-all">{profile?.email || '—'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Phone Number</p>
                <p className="font-medium text-slate-900">{profile?.phoneNumber || '—'}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-200">
            Company & Representative
          </h4>
          <div className="space-y-3.5 text-sm">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <Building className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Company Name</p>
                <p className="font-medium text-slate-900">{profile?.companyName || '—'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Address</p>
                <p className="font-medium text-slate-900">{profile?.address || '—'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Account Status</p>
                <div className="mt-0.5">
                  <StatusBadge value={profile?.customerStatus || 'Active'} />
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Account Created Date</p>
                <p className="font-medium text-slate-900">{formatDateTime(profile?.createdAt)}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500">Assigned Sales Representative</p>
                <p className="font-medium text-slate-900">{rep?.name || 'Unassigned'}</p>
                {rep?.email && <p className="text-xs text-slate-500 break-all">{rep.email}</p>}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Read-Only Notice + Contact Manager Trigger */}
      <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-slate-600">
        <div className="flex items-start gap-3">
          <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <p>
            Registered customer profile fields are read-only here. If your name, email, phone, or
            company details need correction, submit a request to your account manager.
          </p>
        </div>
        <Link
          to="/customer/contact?category=Profile%20Correction"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 shrink-0 self-start sm:self-auto"
        >
          Request Update
        </Link>
      </div>
    </div>
  );
};

export default CustomerProfilePage;
