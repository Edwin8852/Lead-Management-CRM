import { useEffect, useRef, useState } from 'react';
import { Camera, Upload, Trash2, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import authService from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../utils/formatters';

const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

const validateSelectedImage = (file) => {
  if (!file) return 'Please choose an image file';
  const lowerName = String(file.name || '').toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const mime = String(file.type || '').toLowerCase();
  const normalizedMime = mime === 'image/jpg' ? 'image/jpeg' : mime;

  if (!hasValidExt || !ALLOWED_MIME_TYPES.includes(normalizedMime)) {
    return 'Only JPG, JPEG, PNG, and WEBP images are allowed';
  }
  if (file.size > MAX_SIZE_BYTES) {
    return 'Profile image must be 5 MB or smaller';
  }
  if (file.size === 0) {
    return 'Selected file is empty';
  }
  return null;
};

/**
 * Shared responsive profile image upload, preview, change, and removal control for all CRM roles.
 */
const ProfileImageManager = ({ currentImage = '', onImageUpdated, onPreviewChange }) => {
  const { updateUserSession } = useAuth();
  const inputRef = useRef(null);

  const [pendingFile, setPendingFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [validationError, setValidationError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const clearPendingSelection = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPendingFile(null);
    setPreviewUrl('');
    setProgress(0);
    onPreviewChange?.('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const err = validateSelectedImage(file);
    if (err) {
      setValidationError(err);
      toast.error(err);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const objectUrl = URL.createObjectURL(file);
    setValidationError('');
    setPendingFile(file);
    setPreviewUrl(objectUrl);
    onPreviewChange?.(objectUrl);
  };

  const handleSave = async () => {
    if (!pendingFile || uploading || removing) return;
    setUploading(true);
    setProgress(0);
    setValidationError('');
    try {
      const res = await authService.uploadProfileImage(pendingFile, (evt) => {
        if (evt.total) {
          setProgress(Math.min(100, Math.round((evt.loaded * 100) / evt.total)));
        }
      });
      const nextImageUrl = res.data?.profileImage || '';
      updateUserSession({ profileImage: nextImageUrl });
      onImageUpdated?.(nextImageUrl);
      clearPendingSelection();
      toast.success(res.message || 'Profile image updated successfully');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to upload profile image');
      setValidationError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleRemove = async () => {
    if (!currentImage || uploading || removing) return;
    setRemoving(true);
    setValidationError('');
    try {
      const res = await authService.removeProfileImage();
      updateUserSession({ profileImage: '' });
      onImageUpdated?.('');
      clearPendingSelection();
      toast.success(res.message || 'Profile image removed');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to remove profile image');
      setValidationError(msg);
      toast.error(msg);
    } finally {
      setRemoving(false);
    }
  };

  const busy = uploading || removing;

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex flex-wrap items-center gap-2">
        {pendingFile ? (
          <>
            <button
              type="button"
              onClick={handleSave}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {uploading ? `Uploading ${progress > 0 ? `${progress}%` : '...'}` : 'Save Photo'}
            </button>
            <button
              type="button"
              onClick={clearPendingSelection}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-50"
            >
              {currentImage ? <Camera className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
              {currentImage ? 'Change Photo' : 'Upload Photo'}
            </button>

            {currentImage && (
              <button
                type="button"
                onClick={handleRemove}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {removing ? 'Removing...' : 'Remove Photo'}
              </button>
            )}
          </>
        )}
      </div>

      {uploading && (
        <div className="w-full max-w-xs h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all duration-150"
            style={{ width: `${Math.max(10, progress)}%` }}
          />
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        {pendingFile
          ? `Preview ready: ${pendingFile.name}. Click Save Photo to apply.`
          : 'Allowed formats: JPG, JPEG, PNG, WEBP (max 5 MB).'}
      </p>

      {validationError && <p className="text-xs text-rose-600">{validationError}</p>}
    </div>
  );
};

export default ProfileImageManager;
