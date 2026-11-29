import { useEffect, useState } from 'react';
import { resolveAssetUrl } from '../../services/apiClient';

const getInitials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

const ROLE_AVATAR_STYLES = {
  admin: 'bg-blue-600 text-white ring-blue-100',
  manager: 'bg-indigo-600 text-white ring-indigo-100',
  sales_executive: 'bg-sky-600 text-white ring-sky-100',
  customer: 'bg-emerald-600 text-white ring-emerald-100'
};

const SIZE_CLASSES = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-20 h-20 text-2xl'
};

const UserAvatar = ({ name = '', role = '', src = '', size = 'md', className = '' }) => {
  const [imgError, setImgError] = useState(false);
  const resolvedSrc = resolveAssetUrl(src);

  useEffect(() => {
    setImgError(false);
  }, [resolvedSrc]);

  const initials = getInitials(name);
  const colorStyle = ROLE_AVATAR_STYLES[role] || 'bg-slate-700 text-white ring-slate-200';
  const sizeStyle = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const showImage = Boolean(resolvedSrc && !imgError);

  return (
    <div
      className={`rounded-full overflow-hidden flex items-center justify-center font-semibold tracking-tight select-none shrink-0 ring-2 ${
        showImage ? 'bg-slate-100 ring-slate-200' : colorStyle
      } ${sizeStyle} ${className}`}
      aria-label={name ? `${name} avatar` : 'User avatar'}
    >
      {showImage ? (
        <img
          src={resolvedSrc}
          alt={name ? `${name} profile` : 'Profile'}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        initials
      )}
    </div>
  );
};

export default UserAvatar;
