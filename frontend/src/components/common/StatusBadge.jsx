import { STATUS_BADGE_STYLES } from '../../utils/constants';

const StatusBadge = ({ value, className = '' }) => {
  if (!value) return null;
  const style = STATUS_BADGE_STYLES[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${style} ${className}`}
    >
      {value}
    </span>
  );
};

export default StatusBadge;
