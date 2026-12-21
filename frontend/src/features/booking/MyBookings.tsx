import { CalendarClock } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { ApiError } from '@/shared/api/problem';
import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';
import { WhenText } from './WhenText';
import { managePath, useManagedBookings } from './booking-api';
import { removeSavedBooking, type SavedBooking } from './saved-bookings';

/**
 * "Tus turnos": upcoming bookings made on this device, each with its link to change or cancel it. Their state comes
 * from the API: cancelled, finished or unknown ones are forgotten.
 */
export function MyBookings({
  slug,
  timeZone,
  saved,
}: {
  slug: string;
  timeZone: string;
  saved: SavedBooking[];
}) {
  const results = useManagedBookings(slug, saved);

  const gone = saved
    .filter((_, i) => {
      const r = results[i];
      const notFound = r?.error instanceof ApiError && r.error.status === 404;
      return notFound || (r?.data && r.data.status !== 'Scheduled');
    })
    .map((b) => b.id)
    .join(',');
  useEffect(() => {
    if (gone) gone.split(',').forEach(removeSavedBooking);
  }, [gone]);

  const upcoming = saved.flatMap((b, i) => {
    const data = results[i]?.data;
    return data?.status === 'Scheduled' ? [{ saved: b, data }] : [];
  });
  if (upcoming.length === 0) return null;

  return (
    <section aria-label={t.booking.mine.title} className="frame-gold bg-card m-1.5 flex flex-col gap-4 p-4">
      <span className="eyebrow">{t.booking.mine.title}</span>
      <ul className="divide-border flex flex-col divide-y">
        {upcoming.map(({ saved: b, data }) => (
          <li key={b.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
            <span className="font-display text-lg font-medium">
              <WhenText startsAt={data.startsAt} timeZone={timeZone} />
            </span>
            <span className="text-muted-foreground text-sm">
              {data.serviceName} · {data.professionalName}
            </span>
            <Button asChild variant="outline" size="sm" className="self-start">
              <Link to={managePath(slug, b.id, b.token)}>
                <CalendarClock />
                {t.booking.mine.manage}
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
