import { MessageCircle } from 'lucide-react';
import { formatMoney } from '@/shared/format/money';
import { locale, t } from '@/shared/i18n';
import { whatsAppLink } from '@/shared/lib/whatsapp';
import { formatMinutes, toLocal } from '@/shared/time/business-time';
import { Button } from '@/shared/ui/button';
import { upperFirst } from '@/shared/ui/calendar';
import { WhenText } from './WhenText';
import type { PublicBooking } from './booking-api';

interface Props {
  booking: PublicBooking;
  timeZone: string;
  /** The phone the customer booked with: the WhatsApp chat opens on it ("message yourself"). */
  phone?: string | undefined;
  onAnother: () => void;
}

/** The confirmation as WhatsApp text: "Jueves 10 de diciembre, 10:00", "$ 14.000". */
function whatsAppText(booking: PublicBooking, timeZone: string) {
  const local = toLocal(booking.startsAt, timeZone);
  const noon = new Date(`${local.date}T12:00:00Z`);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(noon);
  return t.booking.confirmed.whatsappMessage({
    name: booking.customerName.trim().split(/\s+/)[0] ?? booking.customerName,
    business: booking.businessName,
    when: `${upperFirst(format({ weekday: 'long' }))} ${format({ day: 'numeric', month: 'long' })}, ${formatMinutes(local.minutes)}`,
    what: `${booking.serviceName} · ${booking.professionalName}`,
    // Plain spaces (Intl uses non-breaking ones) and no cents when there are none.
    price: formatMoney(booking.price, booking.currency).replace(/\s/g, ' ').replace(/,00$/, ''),
  });
}

/** The booking as a ticket: double gold frame, dotted leaders between labels and values. */
export function ConfirmedStep({ booking, timeZone, phone, onAnother }: Props) {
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

      <div className="flex flex-col gap-2">
        <Button asChild size="lg" className="self-start">
          <a href={whatsAppLink(phone, whatsAppText(booking, timeZone))} target="_blank" rel="noreferrer">
            <MessageCircle />
            {t.booking.confirmed.whatsapp}
          </a>
        </Button>
        <p className="text-muted-foreground text-sm">{t.booking.confirmed.whatsappHint}</p>
      </div>

      <p className="text-muted-foreground text-sm">{t.booking.confirmed.payAtPlace}</p>
      <Button variant="outline" className="self-start" onClick={onAnother}>
        {t.booking.confirmed.another}
      </Button>
    </section>
  );
}
