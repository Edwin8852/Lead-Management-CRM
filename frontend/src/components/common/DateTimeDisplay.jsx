import { useEffect, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';

const formatFullDate = (date) => {
  const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
  const day = date.getDate();
  const month = date.toLocaleDateString('en-US', { month: 'long' });
  const year = date.getFullYear();
  return `${weekday}, ${day} ${month} ${year}`;
};

const formatCompactDate = (date) => {
  const day = date.getDate();
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
};

const formatLiveTime = (date) =>
  date
    .toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    })
    .replace(/\s?(am|pm)$/i, (_, period) => ` ${period.toUpperCase()}`);

/**
 * Self-contained live local date & clock widget for the shared navbar.
 * Maintains its own 1-second interval state so parent layouts and dashboards do not re-render every second.
 */
const DateTimeDisplay = () => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setNow(new Date());
    const intervalId = setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => clearInterval(intervalId);
  }, []);

  const fullDate = formatFullDate(now);
  const compactDate = formatCompactDate(now);
  const liveTime = formatLiveTime(now);

  return (
    <div
      className="flex items-center shrink-0"
      aria-label={`Current date and time: ${fullDate}, ${liveTime}`}
    >
      {/* Mobile compact view (< 768px) */}
      <div className="flex md:hidden flex-col items-end justify-center px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-right leading-tight">
        <span className="text-[10px] font-medium text-slate-500 whitespace-nowrap">
          {compactDate}
        </span>
        <span className="text-[11px] font-semibold text-slate-800 tabular-nums whitespace-nowrap">
          {liveTime}
        </span>
      </div>

      {/* Tablet & Desktop view (>= 768px) */}
      <div className="hidden md:flex items-center gap-2.5 lg:gap-3 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span className="hidden lg:inline font-medium text-slate-700">{fullDate}</span>
          <span className="inline lg:hidden font-medium text-slate-700">{compactDate}</span>
        </div>
        <span className="h-3.5 w-px bg-slate-300" aria-hidden="true" />
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span className="font-semibold text-slate-900 tabular-nums">{liveTime}</span>
        </div>
      </div>
    </div>
  );
};

export default DateTimeDisplay;
