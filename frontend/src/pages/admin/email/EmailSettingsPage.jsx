import { useEffect, useState } from 'react';
import {
  Settings,
  MailCheck,
  Lock,
  Send,
  CheckCircle2,
  AlertTriangle,
  Eye,
  EyeOff,
  Info
} from 'lucide-react';
import { toast } from 'sonner';
import emailReportService from '../../../services/emailReportService';
import { useAuth } from '../../../context/AuthContext';
import { extractErrorMessage } from '../../../utils/formatters';
import Spinner from '../../../components/common/Spinner';

const EmailSettingsPage = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [statusMeta, setStatusMeta] = useState({
    isConfigured: false,
    hasPassword: false,
    configStatusMessage: '',
    source: 'unconfigured'
  });

  const [form, setForm] = useState({
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    smtpUser: '',
    smtpPass: '',
    senderName: 'Lead Management CRM',
    senderEmail: ''
  });

  const [testEmailAddr, setTestEmailAddr] = useState(user?.email || '');

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await emailReportService.getEmailSettings();
      const d = res.data || {};
      setForm({
        smtpHost: d.smtpHost || 'smtp.gmail.com',
        smtpPort: d.smtpPort || 587,
        smtpUser: d.smtpUser || '',
        smtpPass: '', // Never populated from API for security
        senderName: d.senderName || 'Lead Management CRM',
        senderEmail: d.senderEmail || ''
      });
      setStatusMeta({
        isConfigured: Boolean(d.isConfigured),
        hasPassword: Boolean(d.hasPassword),
        configStatusMessage: d.configStatusMessage || '',
        source: d.source || 'unconfigured'
      });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load email settings'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    const portNum = Number(form.smtpPort);
    if (!form.smtpHost.trim()) {
      toast.error('SMTP Host is required');
      return;
    }
    if (!portNum || Number.isNaN(portNum) || portNum < 1 || portNum > 65535) {
      toast.error('Valid SMTP Port (e.g. 587) is required');
      return;
    }
    if (!form.smtpUser.trim()) {
      toast.error('SMTP Username (Gmail address) is required');
      return;
    }
    if (!form.smtpPass && !statusMeta.hasPassword) {
      toast.error('Gmail App Password is required for initial configuration');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.senderEmail.trim())) {
      toast.error('Valid Sender Email address is required');
      return;
    }

    setSaving(true);
    try {
      const res = await emailReportService.updateEmailSettings({
        smtpHost: form.smtpHost.trim(),
        smtpPort: portNum,
        smtpUser: form.smtpUser.trim(),
        smtpPass: form.smtpPass, // Blank leaves existing encrypted secret intact on backend
        senderName: form.senderName.trim() || 'Lead Management CRM',
        senderEmail: form.senderEmail.trim()
      });
      const d = res.data || {};
      setStatusMeta({
        isConfigured: Boolean(d.isConfigured),
        hasPassword: Boolean(d.hasPassword),
        configStatusMessage: d.configStatusMessage || '',
        source: d.source || 'database'
      });
      setForm((prev) => ({ ...prev, smtpPass: '' }));
      setShowPassword(false);
      toast.success('Gmail SMTP settings encrypted and saved securely');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save SMTP settings'));
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async (e) => {
    e.preventDefault();
    const targetEmail = testEmailAddr.trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      toast.error('Please enter a valid recipient email address to test');
      return;
    }

    const hasFormSmtpUser = Boolean(form.smtpUser.trim());
    const hasFormPassOrStored = Boolean(form.smtpPass.trim() || statusMeta.hasPassword);
    const hasFormSender = Boolean(form.senderEmail.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.senderEmail.trim()));
    const hasCompleteFormConfig = Boolean(
      form.smtpHost.trim() &&
        Number(form.smtpPort) >= 1 &&
        Number(form.smtpPort) <= 65535 &&
        hasFormSmtpUser &&
        hasFormPassOrStored &&
        hasFormSender
    );

    if (!statusMeta.isConfigured && !hasCompleteFormConfig) {
      toast.error(
        'Please complete your Gmail Address, 16-char App Password, and Sender Email in SMTP Server Configuration before sending a test email.'
      );
      return;
    }

    setTesting(true);
    try {
      const testPayload = hasCompleteFormConfig
        ? {
            toEmail: targetEmail,
            smtpHost: form.smtpHost.trim(),
            smtpPort: Number(form.smtpPort),
            smtpUser: form.smtpUser.trim(),
            ...(form.smtpPass.trim() ? { smtpPass: form.smtpPass.trim() } : {}),
            senderName: form.senderName.trim() || 'Lead Management CRM',
            senderEmail: form.senderEmail.trim()
          }
        : { toEmail: targetEmail };

      await emailReportService.sendTestEmail(testPayload);
      if (!statusMeta.isConfigured && hasCompleteFormConfig) {
        toast.success(
          `Test email sent to ${targetEmail}! Click "Save Settings" to persist these SMTP credentials.`
        );
      } else {
        toast.success(`Test email sent successfully to ${targetEmail}`);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'SMTP test failed'));
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20">
        <Spinner size="lg" label="Loading email settings..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Email Settings</h2>
          <p className="text-sm text-slate-500">
            Configure Gmail SMTP STARTTLS credentials for real user invitations and scheduled CRM reports
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border self-start sm:self-auto ${
            statusMeta.isConfigured
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          {statusMeta.isConfigured ? (
            <CheckCircle2 className="w-3.5 h-3.5" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5" />
          )}
          {statusMeta.isConfigured
            ? `SMTP Ready (${statusMeta.source})`
            : statusMeta.configStatusMessage || 'SMTP Not Configured'}
        </span>
      </div>

      {/* Gmail App Password Setup Notice */}
      <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 flex items-start gap-3 text-xs sm:text-sm text-blue-900">
        <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Gmail SMTP Requirements (STARTTLS Port 587)</p>
          <p className="mt-0.5 text-blue-800">
            Use <span className="font-mono font-semibold">smtp.gmail.com</span> on port{' '}
            <span className="font-mono font-semibold">587</span> with your full Gmail address and a
            16-character <strong>Gmail App Password</strong> (generated from Google Account →
            Security → 2-Step Verification → App passwords), not your regular Gmail password.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-3 flex items-center gap-2">
            <Settings className="w-4 h-4 text-blue-600" />
            SMTP Server Configuration
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">SMTP Host</label>
              <input
                type="text"
                value={form.smtpHost}
                onChange={(e) => setForm((p) => ({ ...p, smtpHost: e.target.value }))}
                placeholder="smtp.gmail.com"
                required
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                SMTP Port (STARTTLS)
              </label>
              <input
                type="number"
                value={form.smtpPort}
                onChange={(e) => setForm((p) => ({ ...p, smtpPort: e.target.value }))}
                placeholder="587"
                required
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                SMTP Username (Gmail Address)
              </label>
              <input
                type="email"
                value={form.smtpUser}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((p) => ({
                    ...p,
                    smtpUser: val,
                    senderEmail: !p.senderEmail || p.senderEmail === p.smtpUser ? val : p.senderEmail
                  }));
                }}
                placeholder="yourname@gmail.com"
                required
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                SMTP Password / App Password{' '}
                {statusMeta.hasPassword && (
                  <span className="text-xs text-emerald-600 font-medium">(Stored Encrypted)</span>
                )}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.smtpPass}
                  onChange={(e) => setForm((p) => ({ ...p, smtpPass: e.target.value }))}
                  autoComplete="new-password"
                  placeholder={
                    statusMeta.hasPassword
                      ? 'Leave blank to keep stored password'
                      : 'Enter 16-char Gmail App Password'
                  }
                  className="w-full pl-3.5 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Sender Name</label>
              <input
                type="text"
                value={form.senderName}
                onChange={(e) => setForm((p) => ({ ...p, senderName: e.target.value }))}
                placeholder="Lead Management CRM"
                required
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Sender Email</label>
              <input
                type="email"
                value={form.senderEmail}
                onChange={(e) => setForm((p) => ({ ...p, senderEmail: e.target.value }))}
                placeholder="yourname@gmail.com"
                required
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
            <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              App Passwords are encrypted with AES-256-GCM before storage in MongoDB, never saved in
              browser storage, and never returned in API responses or Email History logs.
            </span>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              {saving ? 'Saving Settings...' : 'Save Settings'}
            </button>
          </div>
        </form>

        {/* Test Email Card */}
        <form
          onSubmit={handleTestEmail}
          className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4 self-start"
        >
          <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-3 flex items-center gap-2">
            <MailCheck className="w-4 h-4 text-emerald-600" />
            Test Email
          </h3>
          <p className="text-xs text-slate-500">
            Save your Gmail SMTP settings first, then enter a recipient email to verify the real
            SMTP connection and send a test message.
          </p>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Test Recipient Email
            </label>
            <input
              type="email"
              value={testEmailAddr}
              onChange={(e) => setTestEmailAddr(e.target.value)}
              placeholder="recipient@gmail.com"
              required
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={testing}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {testing ? 'Sending Test Email...' : 'Send Test Email'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default EmailSettingsPage;
