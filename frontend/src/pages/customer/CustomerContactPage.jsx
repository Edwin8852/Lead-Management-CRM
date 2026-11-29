import { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  UserCheck,
  Mail,
  Phone,
  Shield,
  Send,
  RefreshCw,
  MessageSquare,
  AlertCircle
} from 'lucide-react';
import { toast } from 'sonner';
import customerService from '../../services/customerService';
import { CONTACT_REQUEST_CATEGORIES } from '../../utils/constants';
import { extractErrorMessage, formatDateTime } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';
import Spinner from '../../components/common/Spinner';

const CustomerContactPage = () => {
  const [searchParams] = useSearchParams();
  const initialCategoryParam = searchParams.get('category') || '';
  const validInitialCategory = CONTACT_REQUEST_CATEGORIES.includes(initialCategoryParam)
    ? initialCategoryParam
    : CONTACT_REQUEST_CATEGORIES[0];

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);
  const [requests, setRequests] = useState([]);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState(validInitialCategory);
  const [message, setMessage] = useState('');
  const [formErrors, setFormErrors] = useState({ subject: '', category: '', message: '' });
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (CONTACT_REQUEST_CATEGORIES.includes(initialCategoryParam)) {
      setCategory(initialCategoryParam);
    }
  }, [initialCategoryParam]);

  const loadContactData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [meRes, reqRes] = await Promise.all([
        customerService.getPortalProfile(),
        customerService.getPortalContactRequests()
      ]);
      setProfile(meRes.data?.customer || null);
      setRequests(reqRes.data?.requests || []);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to load contact page information');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContactData();
  }, [loadContactData]);

  const validateForm = () => {
    const nextErrors = { subject: '', category: '', message: '' };
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();

    if (!trimmedSubject) nextErrors.subject = 'Subject is required';
    else if (trimmedSubject.length < 3) nextErrors.subject = 'Subject must be at least 3 characters';
    else if (trimmedSubject.length > 150) nextErrors.subject = 'Subject cannot exceed 150 characters';

    if (!CONTACT_REQUEST_CATEGORIES.includes(category)) {
      nextErrors.category = 'Please select a valid category';
    }

    if (!trimmedMessage) nextErrors.message = 'Message is required';
    else if (trimmedMessage.length < 10) nextErrors.message = 'Message must be at least 10 characters';
    else if (trimmedMessage.length > 2000) nextErrors.message = 'Message cannot exceed 2000 characters';

    setFormErrors(nextErrors);
    return !nextErrors.subject && !nextErrors.category && !nextErrors.message;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!validateForm()) return;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await customerService.createPortalContactRequest({
        subject: subject.trim(),
        category,
        message: message.trim()
      });
      toast.success(res.message || 'Contact request submitted successfully');
      setSubject('');
      setMessage('');
      setFormErrors({ subject: '', category: '', message: '' });
      if (res.data) {
        setRequests((prev) => [res.data, ...prev]);
      } else {
        loadContactData();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to submit contact request'));
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  if (loading) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading support contacts..." />
      </div>
    );
  }

  const rep = profile?.accountManager || null;
  const manager = profile?.manager || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Contact Us</h2>
          <p className="text-sm text-slate-500">
            Reach your assigned representative or submit a request directly to our team
          </p>
        </div>
        <button
          type="button"
          onClick={loadContactData}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-sm text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadContactData}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Contact Cards: Representative + Manager */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-3">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
            <UserCheck className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">Assigned Sales Representative</h3>
          </div>
          {rep ? (
            <div className="space-y-2.5 text-sm">
              <p className="font-semibold text-slate-900">{rep.name}</p>
              {rep.email && (
                <p className="flex items-center gap-2 text-slate-600 break-all">
                  <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                  {rep.email}
                </p>
              )}
              {rep.phoneNumber && (
                <p className="flex items-center gap-2 text-slate-600">
                  <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                  {rep.phoneNumber}
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              No individual representative is currently assigned. Use the form below to reach our support team.
            </p>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-3">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
            <Shield className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-900">Manager Contact Information</h3>
          </div>
          {manager ? (
            <div className="space-y-2.5 text-sm">
              <p className="font-semibold text-slate-900">{manager.name}</p>
              {manager.email && (
                <p className="flex items-center gap-2 text-slate-600 break-all">
                  <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                  {manager.email}
                </p>
              )}
              {manager.phoneNumber && (
                <p className="flex items-center gap-2 text-slate-600">
                  <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                  {manager.phoneNumber}
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Manager escalation details are handled through the request form below.
            </p>
          )}
        </div>
      </div>

      {/* Contact Request Form & Submitted History */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        <form
          noValidate
          onSubmit={handleSubmit}
          className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <MessageSquare className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">Submit a Request</h3>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Request Category <span className="text-rose-500">*</span>
            </label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                if (formErrors.category) setFormErrors((p) => ({ ...p, category: '' }));
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {CONTACT_REQUEST_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {formErrors.category && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.category}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Subject <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                if (formErrors.subject) setFormErrors((p) => ({ ...p, subject: '' }));
              }}
              placeholder="Brief summary of your request"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {formErrors.subject && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.subject}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Message <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows="4"
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (formErrors.message) setFormErrors((p) => ({ ...p, message: '' }));
              }}
              placeholder="Provide details so our team can assist you promptly..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {formErrors.message && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Submit Request'}
          </button>
        </form>

        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              My Submitted Requests ({requests.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {requests.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                You have not submitted any contact requests yet.
              </p>
            ) : (
              requests.map((reqItem) => (
                <div key={reqItem._id} className="px-6 py-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900">
                        {reqItem.subject}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                        {reqItem.category}
                      </span>
                      <StatusBadge value={reqItem.status} />
                    </div>
                    <span className="text-xs text-slate-500">
                      {formatDateTime(reqItem.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 whitespace-pre-line">{reqItem.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerContactPage;
