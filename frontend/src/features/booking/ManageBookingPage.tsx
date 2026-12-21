import { CalendarClock, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ApiError, errorMessage } from '@/shared/api/problem';
import { formatMoney } from '@/shared/format/money';
import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';
import { Shell } from './BookingShell';
import { AddToCalendar } from './AddToCalendar';
import { BusinessContact } from './BusinessContact';
import { bigButton } from './big-button';
import { WhenText } from './WhenText';
import { useCancelManagedBooking, useManagedBooking, usePublicCatalog } from './booking-api';
import { removeSavedBooking, saveBooking } from './saved-bookings';

const m = t.booking.manage;

/**
 * The customer's own booking (/r/:slug/turno/:id?t=…), opened from the confirmation or the WhatsApp reminder: see
 * it, cancel it, or move it (book the new time; the old one is cancelled when the new one is confirmed).
 */
export function ManageBookingPage() {
  const { slug = '', id = '' } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('t') ?? '';
  const catalog = usePublicCatalog(slug);
  const booking = useManagedBooking(slug, id, token);
  const cancel = useCancelManagedBooking(slug);
  const [confirming, setConfirming] = useState(false);

  // Opened from the link (e.g. the WhatsApp reminder): remember it on this device while it is still ahead.
  const status = booking.data?.status;
  const startsAt = booking.data?.startsAt;
  useEffect(() => {
    if (status === 'Scheduled' && startsAt) saveBooking({ slug, id, token, startsAt });
    else if (status) removeSavedBooking(id);
  }, [slug, id, token, status, startsAt]);

  if (catalog.isPending || booking.isPending) {
    return (
      <Shell name={catalog.data?.business.name}>
        <p className="text-muted-foreground">{m.loading}</p>
      </Shell>
    );
  }

  if (catalog.isError || booking.isError) {
    const error = catalog.error ?? booking.error;
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <Shell name={catalog.data?.business.name}>
        <p role="alert" className="text-destructive text-sm">
          {notFound ? m.notFound : errorMessage(error)}
        </p>
        {catalog.data && (
          <Button asChild size="lg" variant="outline" className={bigButton}>
            <Link to={`/r/${slug}`}>{m.bookAgain}</Link>
          </Button>
        )}
      </Shell>
    );
  }

  const { business } = catalog.data;
  const b = booking.data;
  const scheduled = b.status === 'Scheduled';
  const rows: [string, React.ReactNode][] = [
    [t.booking.confirmed.when, <WhenText key="when" startsAt={b.startsAt} timeZone={business.timeZone} />],
    [t.booking.confirmed.what, b.serviceName],
    [t.booking.confirmed.who, b.professionalName],
    [t.booking.confirmed.price, formatMoney(b.price, b.currency)],
    [m.statusLabel, m.status[b.status] ?? b.status],
  ];

  return (
    <Shell name={business.name}>
      <section aria-label={m.title} className="rise flex flex-col gap-6">
        <div className="bg-card frame-gold m-1.5 flex flex-col gap-5 p-6">
          <h2 className="text-3xl leading-tight">{m.title}</h2>
          <dl className="flex flex-col gap-3 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-baseline gap-3">
                <dt className="text-muted-foreground text-xs tracking-[0.18em] uppercase">{label}</dt>
                <span className="leader" aria-hidden />
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {cancel.isSuccess && (
          <p role="status" className="text-primary text-sm">
            {m.cancelled}
          </p>
        )}
        {cancel.isError && (
          <p role="alert" className="text-destructive text-sm">
            {errorMessage(cancel.error)}
          </p>
        )}

        {b.canCancel && !confirming && (
          <div className="flex flex-col gap-3">
            <Button asChild size="lg" className={bigButton}>
              <Link to={`/r/${slug}?cambiar=${b.appointmentId}&t=${encodeURIComponent(token)}`}>
                <CalendarClock className="size-5" />
                {m.change}
              </Link>
            </Button>
            <p className="text-muted-foreground text-sm">{m.changeHint}</p>
            <Button
              size="lg"
              variant="outline"
              className={bigButton}
              onClick={() => {
                cancel.reset();
                setConfirming(true);
              }}
            >
              <X className="size-5" />
              {m.cancel}
            </Button>
          </div>
        )}

        {b.canCancel && confirming && (
          <div role="group" aria-label={m.confirmCancel} className="flex flex-col gap-3">
            <p className="text-sm">{m.confirmCancel}</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                size="lg"
                variant="destructive"
                className={bigButton}
                disabled={cancel.isPending}
                onClick={() =>
                  cancel.mutate({ id: b.appointmentId, token }, { onSettled: () => setConfirming(false) })
                }
              >
                {cancel.isPending ? m.cancelling : m.confirmYes}
              </Button>
              <Button
                size="lg"
                variant="outline"
                className={bigButton}
                disabled={cancel.isPending}
                onClick={() => setConfirming(false)}
              >
                {m.confirmNo}
              </Button>
            </div>
          </div>
        )}

        {scheduled && !b.canCancel && <p className="text-sm">{m.tooLate}</p>}

        {scheduled && !cancel.isSuccess && (
          <AddToCalendar slug={slug} token={token} booking={b} address={business.address} />
        )}

        {!scheduled && (
          <Button asChild size="lg" variant="outline" className={bigButton}>
            <Link to={`/r/${slug}`}>{m.bookAgain}</Link>
          </Button>
        )}

        <BusinessContact business={business} />
      </section>
    </Shell>
  );
}
