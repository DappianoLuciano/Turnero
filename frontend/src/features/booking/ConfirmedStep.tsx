import { CalendarClock, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { formatMoney } from '@/shared/format/money';
import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';
import { AddToCalendar } from './AddToCalendar';
import { BusinessContact } from './BusinessContact';
import { bigButton } from './big-button';
import { WhenText } from './WhenText';
import { managePath, type PublicBooking, type PublicCatalog } from './booking-api';

interface Props {
  slug: string;
  booking: PublicBooking;
  business: PublicCatalog['business'];
  /** Set when this booking replaced another one: whether the old one could be cancelled. */
  replaced?: 'ok' | 'failed' | null;
  onAnother: () => void;
}

/** The booking as a ticket: double gold frame, dotted leaders between labels and values. */
export function ConfirmedStep({ slug, booking, business, replaced, onAnother }: Props) {
  const timeZone = business.timeZone;
  const manage = managePath(slug, booking.appointmentId, booking.manageToken);
  const rows: [string, React.ReactNode][] = [
    [t.booking.confirmed.when, <WhenText key="when" startsAt={booking.startsAt} timeZone={timeZone} />],
    [t.booking.confirmed.what, booking.serviceName],
    [t.booking.confirmed.who, booking.professionalName],
    [t.booking.confirmed.price, formatMoney(booking.price, booking.currency)],
  ];

  return (
    <section aria-label={t.booking.confirmed.title} className="rise flex flex-col gap-6">
      <div className="bg-card frame-gold m-1.5 flex flex-col gap-5 p-6">
        <span className="text-primary font-display text-4xl leading-none" aria-hidden>
          ✓
        </span>
        <h2 className="text-3xl leading-tight">{t.booking.confirmed.title}</h2>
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

      {replaced && (
        <p
          role={replaced === 'failed' ? 'alert' : 'status'}
          className={replaced === 'failed' ? 'text-destructive text-sm' : 'text-primary text-sm'}
        >
          {replaced === 'failed' ? t.booking.confirmed.replaceFailed : t.booking.confirmed.replaced}
        </p>
      )}

      <AddToCalendar slug={slug} token={booking.manageToken} booking={booking} address={business.address} />

      <div className="flex flex-col gap-2">
        <Button asChild size="lg" variant="outline" className={bigButton}>
          <Link to={manage}>
            <CalendarClock className="size-5" />
            {t.booking.confirmed.manage}
          </Link>
        </Button>
        <p className="text-muted-foreground text-sm">{t.booking.confirmed.manageHint}</p>
      </div>

      <p className="text-muted-foreground text-sm">{t.booking.confirmed.payAtPlace}</p>
      <Button size="lg" variant="outline" className={bigButton} onClick={onAnother}>
        <Plus className="size-5" />
        {t.booking.confirmed.another}
      </Button>

      <BusinessContact business={business} />
    </section>
  );
}
