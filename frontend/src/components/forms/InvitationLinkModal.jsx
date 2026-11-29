import { useState, useEffect } from 'react';
import { Copy, Check, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { toast } from 'sonner';
import Modal from '../common/Modal';
import StatusBadge from '../common/StatusBadge';
import { formatDateTime } from '../../utils/formatters';

const InvitationLinkModal = ({ isOpen, onClose, invitationInfo }) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [isOpen, invitationInfo?.invitationUrl]);

  if (!invitationInfo) return null;

  const {
    customerName,
    email,
    invitationStatus,
    emailDeliveryStatus,
    expiresAt,
    invitationUrl,
    message
  } = invitationInfo;

  const handleCopy = async () => {
    if (!invitationUrl) return;
    try {
      await navigator.clipboard.writeText(invitationUrl);
      setCopied(true);
      toast.success('Invitation link copied to clipboard');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Unable to copy automatically. Please select and copy the link manually.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Customer Invitation Link"
      subtitle={customerName ? `${customerName}${email ? ` · ${email}` : ''}` : email || ''}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {emailDeliveryStatus === 'FAILED' ? (
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Automatic Email Delivery Failed</p>
              <p className="mt-0.5 text-amber-800">
                {message || 'Email service is currently unavailable.'} Copy the secure single-use invitation link below and share it manually (e.g., via WhatsApp).
              </p>
            </div>
          </div>
        ) : emailDeliveryStatus === 'SENT' ? (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Invitation Email Sent</p>
              <p className="mt-0.5 text-emerald-800">
                Automatic email was delivered to {email}. You can also copy this backup link below.
              </p>
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 flex items-start gap-2.5 text-xs text-blue-900">
            <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Manual Secure Invitation Link Ready</p>
              <p className="mt-0.5 text-blue-800">
                Copy and share this single-use setup link directly with {customerName || 'the customer'}.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <span>Invitation:</span>
            <StatusBadge value={invitationStatus || 'PENDING'} />
          </div>
          <div className="flex items-center gap-1.5">
            <span>Email Delivery:</span>
            <StatusBadge value={emailDeliveryStatus || 'NOT_SENT'} />
          </div>
          {expiresAt && (
            <div className="flex items-center gap-1 text-slate-500">
              <Clock className="w-3.5 h-3.5" />
              <span>Expires {formatDateTime(expiresAt)}</span>
            </div>
          )}
        </div>

        {invitationUrl && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Single-Use Invitation Link
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={invitationUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Link'}
              </button>
            </div>
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default InvitationLinkModal;
