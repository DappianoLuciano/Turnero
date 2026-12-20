import { Link } from 'react-router';
import { useAppointments, type Appointment } from '@/features/agenda/agenda-api';
import { useSession } from '@/features/auth/use-session';
import { useBusiness } from '@/features/business/business-api';
import { useCashDay } from '@/features/cash/cash-api';
import { navItems } from '@/features/panel/navigation';
import { BookingLinkCard } from './BookingLinkCard';
import { useDailyPayments } from '@/features/payments/payments-api';
import { useSchedules, type WorkingBlock } from '@/features/schedules/schedules-api';
import { errorMessage } from '@/shared/api/problem';
import { formatMoney } from '@/shared/format/money';
import { locale, t } from '@/shared/i18n';
import { addDays, formatDate, formatMinutes, toLocal, todayIn } from '@/shared/time/business-time';
import { Button } from '@/shared/ui/button';

const QUICK_LINKS = ['/app/agenda', '/app/customers', '/app/payments', '/app/cash-register'];
const UPCOMING_LIMIT = 5;

/** Dashboard: what happens today, at a glance. */
export function HomePage() {
  const session = useSession();
  const name = session.status === 'authenticated' ? session.user.fullName : '';
  const business = useBusiness();

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-4xl md:text-5xl">{t.panel.home.greeting(name)}</h1>
        <p className="text-muted-foreground">{t.panel.home.description}</p>
      </div>

      {business.isError && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(business.error)}
        </p>
      )}
      {business.data && <Today timeZone={business.data.timeZone} currency={business.data.currency} />}

      {business.data && <BookingLinkCard slug={business.data.slug} />}

      <div className="flex flex-col gap-2">
        <h2 className="text-2xl">{t.panel.home.quickLinks}</h2>
        <div className="flex flex-wrap gap-2">
          {navItems
            .filter((item) => QUICK_LINKS.includes(item.to))
            .map(({ to, label, icon: Icon }) => (
              <Button key={to} asChild variant="outline">
                <Link to={to}>
                  <Icon />
                  {label}
                </Link>
              </Button>
            ))}
        </div>
      </div>
    </section>
  );
}

/**
 * The day the dashboard shows appointments for: today, or, when nobody works today (Sunday at a barbershop), the
 * next day with working hours. Without loaded hours, today.
 */
function agendaDay(today: string, blocks: WorkingBlock[] | undefined): string {
  const workingDays = new Set(blocks?.map((b) => b.dayOfWeek));
  if (workingDays.size === 0) return today;
  for (let i = 0; i < 7; i++) {
    const day = addDays(today, i);
    if (workingDays.has(new Date(`${day}T12:00:00Z`).getUTCDay())) return day;
  }
  return today;
}

/** "lunes 21/12" (built by hand: Safari writes "21-12" with `day`/`month` options). */
const dayName = (date: string) =>
  `${new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))} ${formatDate(date).slice(0, 5)}`;

function Today({ timeZone, currency }: { timeZone: string; currency: string }) {
  const today = todayIn(timeZone);
  const schedules = useSchedules();
  // Wait for the hours before asking for appointments, so the list doesn't jump from today to Monday.
  const day = schedules.isPending ? null : agendaDay(today, schedules.data);
  const isToday = day === today;
  const appointments = useAppointments(day);
  const payments = useDailyPayments(today);
  const cash = useCashDay(today);

  const failure = appointments.error ?? payments.error ?? cash.error;
  const list = appointments.data ?? [];
  const nowMinutes = toLocal(new Date(), timeZone).minutes;
  const pending = list.filter((a) => a.status === 'Scheduled');
  const upcoming = pending
    .filter((a) => !isToday || toLocal(a.startsAt, timeZone).minutes >= nowMinutes)
    .slice(0, UPCOMING_LIMIT);
  const money = (amount: number) => formatMoney(amount, currency);
  const label = day && !isToday ? dayName(day) : null;

  return (
    <div className="flex flex-col gap-4">
      {failure != null && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(failure)}
        </p>
      )}

      {label && (
        <p className="border-primary text-muted-foreground border-l-2 py-1 pl-3 text-sm">
          {t.panel.home.closedToday(label)}
        </p>
      )}

      <div className="bg-border grid gap-px border sm:grid-cols-3">
        <Card
          label={label ? t.panel.home.appointmentsOn(label) : t.panel.home.appointmentsToday}
          value={appointments.isSuccess ? String(list.length) : '…'}
          hint={appointments.isSuccess ? t.panel.home.pending(pending.length) : undefined}
        />
        <Card
          label={t.panel.home.collectedToday}
          value={payments.isSuccess ? money(payments.data.total) : '…'}
        />
        <Card label={t.panel.home.cashExpected} value={cash.isSuccess ? money(cash.data.expected) : '…'} />
      </div>

      <div>
        <h2 className="mb-3 text-2xl">{label ? t.panel.home.upcomingOn(label) : t.panel.home.upcoming}</h2>
        {appointments.isSuccess && upcoming.length === 0 && (
          <p className="text-muted-foreground text-sm">
            {label ? t.panel.home.noUpcomingOn(label) : t.panel.home.noUpcoming}
          </p>
        )}
        <ul className="divide-border flex flex-col divide-y border-y text-sm">
          {day &&
            upcoming.map((a) => <UpcomingRow key={a.id} appointment={a} timeZone={timeZone} date={day} />)}
        </ul>
      </div>
    </div>
  );
}

function Card({ label, value, hint }: { label: string; value: string; hint?: string | undefined }) {
  return (
    <div className="bg-card flex flex-col gap-2 p-5">
      <p className="eyebrow">{label}</p>
      <p className="font-display text-4xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    </div>
  );
}

function UpcomingRow({
  appointment,
  timeZone,
  date,
}: {
  appointment: Appointment;
  timeZone: string;
  date: string;
}) {
  const time = formatMinutes(toLocal(appointment.startsAt, timeZone).minutes);
  return (
    <li>
      <Link
        to={`/app/agenda?date=${date}`}
        className="group flex flex-wrap items-baseline gap-x-5 gap-y-1 py-3"
      >
        <span className="font-display text-primary w-14 text-xl font-semibold tabular-nums">{time}</span>
        <span className="group-hover:text-primary flex-1 font-medium transition-colors">
          {appointment.customerName}
        </span>
        <span className="text-muted-foreground">
          {appointment.serviceName} · {appointment.professionalName}
        </span>
      </Link>
    </li>
  );
}
