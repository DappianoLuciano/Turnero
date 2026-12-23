import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { locale, t } from '@/shared/i18n';
import { cn } from '@/shared/lib/utils';
import { addDays, formatDate } from '@/shared/time/business-time';

interface Props {
  /** Selected day, `YYYY-MM-DD`. */
  value: string;
  onChange: (value: string) => void;
  /** The business's today (`YYYY-MM-DD`): marked with a frame. */
  today: string;
  /** First and last selectable days (`YYYY-MM-DD`), inclusive. */
  min?: string;
  max?: string;
}

const utc = (date: string) => new Date(`${date}T12:00:00Z`);
const monthOf = (date: string) => `${date.slice(0, 7)}-01`;
const shiftMonth = (month: string, delta: number) => {
  const d = utc(month);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 10);
};
/** Monday = 0 ... Sunday = 6 (weeks start on Monday in Argentina). */
const mondayIndex = (date: string) => (utc(date).getUTCDay() + 6) % 7;

/** Spanish dates are lower case: only the first letter goes up ("Diciembre de 2026"). */
export const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const monthTitle = (month: string) =>
  new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(month));
const longDate = (date: string) =>
  new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    utc(date),
  );
// 2024-01-01 was a Monday.
const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
    .format(utc(addDays('2024-01-01', i)))
    .slice(0, 2),
);

/**
 * Month calendar in the brand style: serif numbers, sharp squares, gold for the chosen day and a gold
 * frame for today. Arrow keys move the focus (and the month when needed); days out of range are disabled.
 */
export function Calendar({ value, onChange, today, min, max }: Props) {
  const [month, setMonth] = useState(() => monthOf(value || today));
  const [focused, setFocused] = useState(value || today);
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const inRange = (date: string) => (!min || date >= min) && (!max || date <= max);
  const first = month;
  const daysInMonth = new Date(
    Date.UTC(utc(month).getUTCFullYear(), utc(month).getUTCMonth() + 1, 0),
  ).getUTCDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => addDays(first, i));
  const canPrev = !min || shiftMonth(month, -1) >= monthOf(min);
  const canNext = !max || shiftMonth(month, 1) <= monthOf(max);

  // After moving with the keyboard, keep the DOM focus on the focused day.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focused}"]`)?.focus();
  }, [focused, month]);

  const move = (delta: number) => {
    const next = addDays(focused, delta);
    if (!inRange(next)) return;
    moved.current = true;
    setFocused(next);
    if (monthOf(next) !== month) setMonth(monthOf(next));
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    move(delta);
  };

  return (
    <div className="flex w-[18.5rem] flex-col gap-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label={t.calendar.previousMonth}
          disabled={!canPrev}
          className="hover:text-primary flex size-8 items-center justify-center transition-colors disabled:opacity-25"
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft className="size-4" />
        </button>
        <p aria-live="polite" className="font-display text-xl font-semibold">
          {upperFirst(monthTitle(month))}
        </p>
        <button
          type="button"
          aria-label={t.calendar.nextMonth}
          disabled={!canNext}
          className="hover:text-primary flex size-8 items-center justify-center transition-colors disabled:opacity-25"
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      <div className="bg-border h-px" aria-hidden />

      <div
        ref={grid}
        role="group"
        aria-label={monthTitle(month)}
        onKeyDown={onKeyDown}
        className="flex flex-col gap-1"
      >
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((day) => (
            <span
              key={day}
              aria-hidden
              className="text-primary/80 text-center text-[0.65rem] font-semibold tracking-[0.15em] uppercase"
            >
              {day}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: mondayIndex(first) }, (_, i) => (
            <span key={`blank-${i}`} aria-hidden />
          ))}
          {days.map((day) => {
            const selected = day === value;
            const isToday = day === today;
            const enabled = inRange(day);
            // Roving tab index: only one day is reachable with Tab, arrows do the rest.
            const tabbable = monthOf(focused) === month ? day === focused : day === first;
            return (
              <button
                key={day}
                type="button"
                data-date={day}
                tabIndex={tabbable ? 0 : -1}
                disabled={!enabled}
                aria-pressed={selected}
                aria-current={isToday ? 'date' : undefined}
                aria-label={longDate(day)}
                title={formatDate(day)}
                className={cn(
                  'font-display relative flex aspect-square items-center justify-center border text-lg tabular-nums transition-colors outline-none',
                  'focus-visible:ring-ring/60 focus-visible:ring-2',
                  selected
                    ? 'border-primary bg-primary text-primary-foreground font-semibold'
                    : isToday
                      ? 'border-primary/70 text-primary'
                      : 'hover:border-primary/60 hover:text-primary border-transparent',
                  !enabled &&
                    'text-muted-foreground/30 hover:text-muted-foreground/30 hover:border-transparent',
                )}
                onFocus={() => setFocused(day)}
                onClick={() => onChange(day)}
              >
                {Number(day.slice(8))}
                {isToday && !selected && (
                  <span aria-hidden className="bg-primary absolute bottom-1 size-1 rotate-45" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="text-muted-foreground flex items-center gap-4 border-t pt-3 text-[0.7rem] tracking-[0.12em] uppercase">
        <span className="flex items-center gap-2">
          <span aria-hidden className="border-primary/70 size-3 border" />
          {t.calendar.today}
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="bg-primary size-3" />
          {t.calendar.selected}
        </span>
      </div>
    </div>
  );
}
