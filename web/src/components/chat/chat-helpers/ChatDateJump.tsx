import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function dateKeyFor(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return toDateKey(new Date());
  return toDateKey(d);
}

export function dateLabelFor(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const target = new Date(year, month - 1, day);
  const today = new Date();
  const todayKey = toDateKey(today);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (dateKey === todayKey) return 'Today';
  if (dateKey === toDateKey(yesterday)) return 'Yesterday';
  return target.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function parseDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function ChatDateJump({
  dateKey,
  label,
  availableDateKeys,
  onSelectDate,
}: {
  dateKey: string;
  label: string;
  availableDateKeys?: Set<string>;
  onSelectDate: (dateKey: string) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom');
  const [month, setMonth] = useState(() => {
    const selected = parseDateKey(dateKey);
    return new Date(selected.getFullYear(), selected.getMonth(), 1);
  });

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const today = new Date();
  const todayKey = toDateKey(today);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const weekCount = Math.ceil((firstWeekday + daysInMonth) / 7);
  const dayCells = Array.from({ length: weekCount * 7 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day >= 1 && day <= daysInMonth ? day : null;
  });

  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
  const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const canGoForward = monthKey < currentMonthKey;

  const toggleOpen = () => {
    if (!open) {
      const selected = parseDateKey(dateKey);
      setMonth(new Date(selected.getFullYear(), selected.getMonth(), 1));
      if (wrapRef.current) {
        const chipRect = wrapRef.current.getBoundingClientRect();
        const scrollParent = wrapRef.current.closest('.chat__scroll');
        const bounds = scrollParent
          ? scrollParent.getBoundingClientRect()
          : { top: 0, bottom: window.innerHeight };
        const spaceBelow = bounds.bottom - chipRect.bottom;
        const spaceAbove = chipRect.top - bounds.top;
        setPlacement(spaceBelow < 300 && spaceAbove > spaceBelow ? 'top' : 'bottom');
      }
    }
    setOpen((prev) => !prev);
  };

  return (
    <div className="date-jump" ref={wrapRef}>
      <button
        type="button"
        className="date-jump__chip"
        onClick={toggleOpen}
        aria-label={`Choose a date, currently ${label}`}
        aria-expanded={open}
      >
        {label}
      </button>

      {open && (
        <div className={`date-jump__popover${placement === 'top' ? ' is-top' : ''}`} role="dialog" aria-label="Jump to date">
          <div className="date-jump__head">
            <button
              type="button"
              className="date-jump__arrow"
              onClick={() => setMonth((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))}
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <strong className="date-jump__month">
              {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </strong>
            <button
              type="button"
              className="date-jump__arrow"
              disabled={!canGoForward}
              onClick={() => setMonth((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))}
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="date-jump__weekdays">
            {WEEKDAYS.map((day, idx) => (
              <span key={idx}>{day}</span>
            ))}
          </div>

          <div className="date-jump__grid">
            {dayCells.map((day, idx) => {
              if (!day) return <span key={idx} className="date-jump__cell is-empty" />;
              const cellDate = new Date(month.getFullYear(), month.getMonth(), day);
              const cellKey = toDateKey(cellDate);
              const isFuture = cellKey > todayKey;
              const isSelected = cellKey === dateKey;
              const isToday = cellKey === todayKey;
              const hasMessages = availableDateKeys ? availableDateKeys.has(cellKey) : false;

              return (
                <button
                  key={cellKey}
                  type="button"
                  disabled={isFuture}
                  className={`date-jump__day${isSelected ? ' is-selected' : ''}${isToday ? ' is-today' : ''}${hasMessages ? ' has-messages' : ''}`}
                  onClick={() => {
                    onSelectDate(cellKey);
                    setOpen(false);
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
