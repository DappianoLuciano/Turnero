import { ArrowLeft, MessageCircle, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { WhenText } from '@/features/booking/WhenText';
import { useBusiness } from '@/features/business/business-api';
import { ApiError, errorMessage } from '@/shared/api/problem';
import { formatMoney } from '@/shared/format/money';
import { t } from '@/shared/i18n';
import { cn } from '@/shared/lib/utils';
import { whatsAppLink, whatsAppNumber } from '@/shared/lib/whatsapp';
import { formatDate, toLocal } from '@/shared/time/business-time';
import { Button } from '@/shared/ui/button';
import { CustomerForm, type CustomerFormValues } from './CustomerForm';
import {
  useCustomer,
  useCustomerAppointments,
  useUpdateCustomer,
  type CustomerAppointment,
} from './customers-api';
import { daysSince } from './visit-text';

const DEFAULT_ZONE = 'America/Argentina/Buenos_Aires';

/** Customer card: contact, notes, visits, total spent and the history of appointments. */
export function CustomerCardPage() {
  const { id = '' } = useParams();
  const customer = useCustomer(id);
  const history = useCustomerAppointments(id);
  const business = useBusiness();
  const update = useUpdateCustomer();
  const [editing, setEditing] = useState(false);
  const timeZone = business.data?.timeZone ?? DEFAULT_ZONE;
  const currency = business.data?.currency ?? 'ARS';

  const back = (
    <Link
      to="/app/customers"
      className="text-muted-foreground hover:text-foreground flex items-center gap-1 self-start text-sm"
    >
      <ArrowLeft className="size-4" />
      {t.customers.card.back}
    </Link>
  );

  if (customer.isPending) {
    return (
      <section className="flex max-w-3xl flex-col gap-4">
        {back}
        <p className="text-muted-foreground">{t.app.loading}</p>
      </section>
    );
  }

  if (customer.isError) {
    const notFound = customer.error instanceof ApiError && customer.error.status === 404;
    return (
      <section className="flex max-w-3xl flex-col gap-4">
        {back}
        <p role="alert" className="text-destructive text-sm">
          {notFound ? t.customers.card.notFound : errorMessage(customer.error)}
        </p>
      </section>
    );
  }

  const c = customer.data;
  const appointments = history.data ?? [];
  const spent = appointments.filter((a) => a.status === 'Completed').reduce((sum, a) => sum + a.price, 0);
  const bookingUrl = business.data ? `${window.location.origin}/r/${business.data.slug}` : '';
  const firstName = c.name.trim().split(/\s+/)[0] ?? c.name;

  const submit = (values: CustomerFormValues) =>
    update.mutate(
      {
        id: c.id,
        name: values.name,
        phone: values.phone || null,
        email: values.email || null,
        notes: values.notes || null,
        isArchived: false,
      },
      { onSuccess: () => setEditing(false) },
    );

  const stats: [string, string][] = [
    [t.customers.card.visits, String(c.visits)],
    [t.customers.card.spent, formatMoney(spent, appointments[0]?.currency ?? currency)],
    [
      t.customers.card.lastVisit,
      c.lastVisitAt
        ? `${formatDate(toLocal(c.lastVisitAt, timeZone).date)} · ${t.customers.daysAgo(daysSince(c.lastVisitAt, timeZone))}`
        : t.customers.card.none,
    ],
    [
      t.customers.card.next,
      c.nextAppointmentAt ? formatDate(toLocal(c.nextAppointmentAt, timeZone).date) : t.customers.card.none,
    ],
  ];

  return (
    <section className="flex max-w-3xl flex-col gap-4">
      {back}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{c.name}</h1>
        <div className="flex flex-wrap gap-2">
          {c.phone && whatsAppNumber(c.phone) && (
            <Button asChild variant="outline">
              <a
                href={whatsAppLink(c.phone, t.customers.comeBackMessage(firstName, bookingUrl))}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle />
                {t.customers.card.whatsapp}
              </a>
            </Button>
          )}
          {!editing && (
            <Button
              onClick={() => {
                update.reset();
                setEditing(true);
              }}
            >
              <Pencil />
              {t.customers.card.edit}
            </Button>
          )}
        </div>
      </div>

      {editing && (
        <CustomerForm
          customer={c}
          pending={update.isPending}
          error={update.error}
          onSubmit={submit}
          onCancel={() => setEditing(false)}
        />
      )}

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="bg-card flex flex-col gap-1 rounded-xl border p-4 shadow-sm">
            <dt className="text-muted-foreground text-xs tracking-[0.14em] uppercase">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="bg-card flex flex-col gap-1 rounded-xl border p-4 shadow-sm">
          <h2 className="text-muted-foreground text-xs tracking-[0.14em] uppercase">
            {t.customers.card.contact}
          </h2>
          {c.phone || c.email ? (
            <p className="text-sm">{[c.phone, c.email].filter(Boolean).join(' · ')}</p>
          ) : (
            <p className="text-muted-foreground text-sm">{t.customers.card.noContact}</p>
          )}
        </div>
        <div className="bg-card flex flex-col gap-1 rounded-xl border p-4 shadow-sm">
          <h2 className="text-muted-foreground text-xs tracking-[0.14em] uppercase">
            {t.customers.card.notes}
          </h2>
          {c.notes ? (
            <p className="text-sm whitespace-pre-line">{c.notes}</p>
          ) : (
            <p className="text-muted-foreground text-sm">{t.customers.card.noNotes}</p>
          )}
        </div>
      </div>

      <h2 className="text-lg font-semibold">{t.customers.card.history}</h2>
      {history.isPending && <p className="text-muted-foreground">{t.app.loading}</p>}
      {history.isError && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(history.error)}
        </p>
      )}
      {history.data?.length === 0 && <p className="text-muted-foreground">{t.customers.card.noHistory}</p>}
      <ul aria-label={t.customers.card.history} className="flex flex-col gap-2">
        {appointments.map((a) => (
          <HistoryRow key={a.id} appointment={a} timeZone={timeZone} />
        ))}
      </ul>
    </section>
  );
}

function HistoryRow({ appointment: a, timeZone }: { appointment: CustomerAppointment; timeZone: string }) {
  return (
    <li className="bg-card flex items-center justify-between gap-4 rounded-xl border p-4 shadow-sm">
      <div className="min-w-0">
        <p className={cn('font-medium', a.status === 'Cancelled' && 'text-muted-foreground line-through')}>
          {a.serviceName}
        </p>
        <p className="text-muted-foreground text-sm">
          <WhenText startsAt={a.startsAt} timeZone={timeZone} /> · {a.professionalName}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 text-sm">
        <span className="font-medium tabular-nums">{formatMoney(a.price, a.currency)}</span>
        <span className="text-muted-foreground text-xs">{t.agenda.status[a.status]}</span>
      </div>
    </li>
  );
}
