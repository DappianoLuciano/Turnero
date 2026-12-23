import { CalendarDays } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/shared/api/problem';
import { locale, t } from '@/shared/i18n';
import { cn } from '@/shared/lib/utils';
import { addDays, formatDate, formatMinutes, todayIn } from '@/shared/time/business-time';
import { Calendar, upperFirst } from '@/shared/ui/calendar';
import { useDaySlots, type BookableSlot, type PublicService } from './booking-api';

const DAYS_SHOWN = 14;
/** Same limit as the API (PublicBookingEndpoints.MaxDaysAhead). */
const MAX_DAYS_AHEAD = 90;

const longDate = (date: string) =>
  new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  );

const weekday = (date: string) =>
  new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  );

interface Props {
  slug: string;
  timeZone: string;
  service: PublicService;
  professionalIds: string[];
  onPick: (slot: BookableSlot) => void;
}

/** Day chips for the next two weeks (or any other date) and the free times of the chosen day. */
export function TimeStep({ slug, timeZone, service, professionalIds, onPick }: Props) {
  const today = todayIn(timeZone);
  const [date, setDate] = useState(today);
  // Until the customer picks a day, start on the first day of the strip with free times (not a closed Sunday).
  const [picked, setPicked] = useState(false);
  const pick = (day: string) => {
    setPicked(true);
    setDate(day);
  };
  const days = Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(today, i));
  const { isPending, error, slots, isClosed } = useDaySlots(slug, professionalIds, service.id, date);
  const lastDay = days[days.length - 1] ?? today;
  const skipping = !picked && !isPending && error == null && slots.length === 0 && date < lastDay;

  // Adjusting state while rendering (React's pattern for derived state): no effect, no extra paint.
  if (skipping) setDate(addDays(date, 1));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const inStrip = days.includes(date);

  // Keep the chosen day visible in the strip (e.g. after picking it in the calendar).
  useEffect(() => {
    strip.current
      ?.querySelector<HTMLElement>(`[data-day="${date}"]`)
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [date]);

  return (
    <section aria-label={t.booking.steps.time} className="flex flex-col gap-4">
      <h2 className="text-3xl">{t.booking.steps.time}</h2>

      <div ref={strip} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {days.map((day) => (
          <button
            key={day}
            data-day={day}
            type="button"
            aria-pressed={day === date}
            aria-label={t.booking.time.dayLabel(weekday(day), formatDate(day))}
            className={`flex min-w-16 shrink-0 flex-col items-center gap-0.5 border px-3 pt-2 pb-2.5 transition-colors ${
              day === date
                ? 'border-primary bg-primary text-primary-foreground'
                : 'hover:border-primary/60 bg-transparent'
            }`}
            onClick={() => pick(day)}
          >
            <span
              className={`text-[0.65rem] tracking-[0.2em] uppercase ${day === date ? '' : 'text-muted-foreground'}`}
            >
              {weekday(day).replace('.', '')}
            </span>
            <span className="font-display text-2xl leading-none font-semibold">
              {formatDate(day).slice(0, 2)}
            </span>
            <span className={`text-[0.65rem] ${day === date ? '' : 'text-muted-foreground'}`}>
              {formatDate(day).slice(3, 5)}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-display text-xl">{upperFirst(longDate(date))}</p>
        <Popover.Root open={calendarOpen} onOpenChange={setCalendarOpen}>
          <Popover.Trigger asChild>
            <button
              type="button"
              className={cn(
                'flex items-center gap-2 border px-3 py-2 text-xs font-semibold tracking-[0.16em] uppercase transition-colors',
                inStrip
                  ? 'hover:border-primary hover:text-primary'
                  : 'border-primary bg-primary text-primary-foreground',
              )}
            >
              <CalendarDays className="size-4" />
              {inStrip ? t.booking.time.otherDate : formatDate(date)}
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="end"
              sideOffset={10}
              collisionPadding={16}
              className="bg-popover text-popover-foreground frame-gold data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 z-50 p-5 shadow-2xl shadow-black/70"
            >
              <Calendar
                value={date}
                today={today}
                min={today}
                max={addDays(today, MAX_DAYS_AHEAD)}
                onChange={(next) => {
                  pick(next);
                  setCalendarOpen(false);
                }}
              />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>

      {(isPending || skipping) && <p className="text-muted-foreground text-sm">{t.booking.time.loading}</p>}
      {error != null && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(error)}
        </p>
      )}
      {!isPending && !skipping && error == null && isClosed && (
        <p className="text-muted-foreground text-sm">{t.booking.time.closed}</p>
      )}
      {!isPending && !skipping && error == null && !isClosed && slots.length === 0 && (
        <p className="text-muted-foreground text-sm">{t.booking.time.none}</p>
      )}

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {slots.map((slot) => (
          <button
            key={slot.startsAt}
            type="button"
            aria-label={t.booking.time.slotLabel(formatMinutes(slot.minutes))}
            className="hover:border-primary hover:text-primary border py-3 text-sm font-medium tabular-nums transition-colors"
            onClick={() => onPick(slot)}
          >
            {formatMinutes(slot.minutes)}
          </button>
        ))}
      </div>
    </section>
  );
}
