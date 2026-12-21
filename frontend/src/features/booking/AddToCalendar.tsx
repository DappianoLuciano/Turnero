import { CalendarDays, CalendarPlus } from 'lucide-react';
import { formatMoney } from '@/shared/format/money';
import { t } from '@/shared/i18n';
import { googleCalendarLink } from '@/shared/lib/calendar';
import { Button } from '@/shared/ui/button';
import { calendarFilePath, managePath } from './booking-api';

interface Booking {
  appointmentId: string;
  businessName: string;
  serviceName: string;
  professionalName: string;
  startsAt: string;
  endsAt: string;
  price: number;
  currency: string;
}

interface Props {
  slug: string;
  token: string;
  booking: Booking;
  address: string | null;
}

/**
 * Two big buttons: the phone's calendar (an .ics served by the API: iPhone offers "add" right away, Android and
 * Outlook open it) and Google Calendar, for those who use it.
 */
export function AddToCalendar({ slug, token, booking, address }: Props) {
  const manageUrl = `${window.location.origin}${managePath(slug, booking.appointmentId, token)}`;
  const google = googleCalendarLink({
    title: t.booking.confirmed.eventTitle(booking.serviceName, booking.businessName),
    details: `${t.booking.confirmed.eventDetails({
      who: booking.professionalName,
      // Plain spaces (Intl uses non-breaking ones) and no cents when there are none.
      price: formatMoney(booking.price, booking.currency).replace(/\s/g, ' ').replace(/,00$/, ''),
    })}\n\n${t.booking.confirmed.eventManage(manageUrl)}`,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    location: address,
  });

  return (
    <section aria-label={t.booking.confirmed.calendarTitle} className="flex flex-col gap-3">
      <span className="eyebrow">{t.booking.confirmed.calendarTitle}</span>
      <Button asChild size="lg" className="h-12 w-full sm:w-auto sm:self-start">
        <a href={calendarFilePath(slug, booking.appointmentId, token)}>
          <CalendarPlus className="size-5" />
          {t.booking.confirmed.calendar}
        </a>
      </Button>
      <Button asChild size="lg" variant="outline" className="h-12 w-full sm:w-auto sm:self-start">
        <a href={google} target="_blank" rel="noreferrer">
          <CalendarDays className="size-5" />
          {t.booking.confirmed.googleCalendar}
        </a>
      </Button>
      <p className="text-muted-foreground text-sm">{t.booking.confirmed.calendarHint}</p>
    </section>
  );
}
