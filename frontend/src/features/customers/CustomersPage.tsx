import { MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useSession } from '@/features/auth/use-session';
import { useBusiness } from '@/features/business/business-api';
import { errorMessage } from '@/shared/api/problem';
import { t } from '@/shared/i18n';
import { whatsAppLink, whatsAppNumber } from '@/shared/lib/whatsapp';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { CustomerForm, type CustomerFormValues } from './CustomerForm';
import {
  PAGE_SIZE,
  useCreateCustomer,
  useCustomers,
  useDeleteCustomer,
  useUpdateCustomer,
  type Customer,
} from './customers-api';
import { lastVisitText } from './visit-text';

/** "Hace mucho que no vienen": customers to invite back. */
const INACTIVE_OPTIONS = [30, 45] as const;

type Editing = { mode: 'create' } | { mode: 'edit'; customer: Customer } | null;

const SEARCH_DEBOUNCE_MS = 300;

const toInput = (values: CustomerFormValues) => ({
  name: values.name,
  phone: values.phone || null,
  email: values.email || null,
  notes: values.notes || null,
});

export function CustomersPage() {
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Editing>(null);
  const [inactiveDays, setInactiveDays] = useState<number | null>(null);

  // Archiving is no longer offered: customers archived before are listed too, and saving one restores it.
  const customers = useCustomers({ search, includeArchived: true, inactiveDays, page });
  const business = useBusiness();
  const timeZone = business.data?.timeZone ?? 'America/Argentina/Buenos_Aires';
  const bookingUrl = business.data ? `${window.location.origin}/r/${business.data.slug}` : '';
  const create = useCreateCustomer();
  const update = useUpdateCustomer();
  const remove = useDeleteCustomer();
  const session = useSession();
  const canDelete = session.status === 'authenticated' && session.user.role === 'Owner';
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  const close = () => {
    create.reset();
    update.reset();
    setEditing(null);
  };

  const submit = (values: CustomerFormValues) => {
    if (editing?.mode === 'edit') {
      update.mutate({ id: editing.customer.id, ...toInput(values), isArchived: false }, { onSuccess: close });
    } else {
      create.mutate(toInput(values), { onSuccess: close });
    }
  };

  const data = customers.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <section className="flex max-w-3xl flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t.customers.title}</h1>
        {!editing && (
          <Button onClick={() => setEditing({ mode: 'create' })}>
            <Plus />
            {t.customers.new}
          </Button>
        )}
      </div>

      {editing && (
        <CustomerForm
          key={editing.mode === 'edit' ? editing.customer.id : 'new'}
          customer={editing.mode === 'edit' ? editing.customer : undefined}
          pending={create.isPending || update.isPending}
          error={create.error ?? (editing.mode === 'edit' ? update.error : null)}
          onSubmit={submit}
          onCancel={close}
        />
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1">
          <Label htmlFor="customer-search" className="sr-only">
            {t.customers.searchLabel}
          </Label>
          <Input
            id="customer-search"
            type="search"
            value={searchText}
            placeholder={t.customers.searchPlaceholder}
            onChange={(event) => setSearchText(event.target.value)}
          />
        </div>
      </div>

      <div role="group" aria-label={t.customers.filters.label} className="flex flex-wrap gap-2">
        {[null, ...INACTIVE_OPTIONS].map((days) => (
          <Button
            key={days ?? 'all'}
            size="sm"
            variant={inactiveDays === days ? 'default' : 'outline'}
            aria-pressed={inactiveDays === days}
            onClick={() => {
              setInactiveDays(days);
              setPage(1);
            }}
          >
            {days === null ? t.customers.filters.all : t.customers.filters.inactive(days)}
          </Button>
        ))}
      </div>
      {inactiveDays !== null && !!data?.items.length && (
        <p className="text-muted-foreground text-sm">{t.customers.inactiveHint}</p>
      )}

      {update.isError && !editing && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(update.error)}
        </p>
      )}
      {remove.isError && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(remove.error)}
        </p>
      )}
      {customers.isPending && <p className="text-muted-foreground">{t.app.loading}</p>}
      {customers.isError && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(customers.error)}
        </p>
      )}
      {data?.items.length === 0 && (
        <p className="text-muted-foreground">
          {search
            ? t.customers.emptySearch
            : inactiveDays !== null
              ? t.customers.emptyInactive(inactiveDays)
              : t.customers.empty}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {data?.items.map((customer) => (
          <li
            key={customer.id}
            className="bg-card flex items-center justify-between gap-4 rounded-xl border p-4 shadow-sm"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-medium">
                <Link
                  to={`/app/customers/${customer.id}`}
                  aria-label={t.customers.open(customer.name)}
                  className="hover:text-primary truncate underline-offset-4 hover:underline"
                >
                  {customer.name}
                </Link>
              </p>
              {(customer.phone || customer.email) && (
                <p className="text-muted-foreground truncate text-sm">
                  {[customer.phone, customer.email].filter(Boolean).join(' · ')}
                </p>
              )}
              <p
                className={cn(
                  'truncate text-sm',
                  inactiveDays !== null ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                {lastVisitText(customer.lastVisitAt, timeZone)}
                {customer.visits > 0 && ` · ${t.customers.visits(customer.visits)}`}
              </p>
              {customer.notes && <p className="text-muted-foreground truncate text-sm">{customer.notes}</p>}
            </div>
            {canDelete && confirmingId === customer.id ? (
              <div
                role="group"
                aria-label={t.customers.confirmRemove(customer.name)}
                className="flex flex-col items-end gap-2"
              >
                <p className="text-sm">{t.customers.confirmRemove(customer.name)}</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setConfirmingId(null)}>
                    {t.customers.confirmNo}
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={remove.isPending}
                    onClick={() =>
                      remove.mutate(customer.id, {
                        onSuccess: () => {
                          setConfirmingId(null);
                          if (data.items.length === 1 && page > 1) setPage(page - 1);
                        },
                      })
                    }
                  >
                    {remove.isPending ? t.customers.removing : t.customers.confirmYes}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t.customers.edit(customer.name)}
                  onClick={() => {
                    update.reset();
                    setEditing({ mode: 'edit', customer });
                  }}
                >
                  <Pencil />
                </Button>
                {customer.phone && whatsAppNumber(customer.phone) && (
                  <Button variant="ghost" size="icon" asChild>
                    <a
                      href={whatsAppLink(
                        customer.phone,
                        t.customers.comeBackMessage(firstName(customer.name), bookingUrl),
                      )}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={t.customers.whatsapp(customer.name)}
                      title={t.customers.whatsapp(customer.name)}
                    >
                      <MessageCircle />
                    </a>
                  </Button>
                )}
                {canDelete && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t.customers.remove(customer.name)}
                    onClick={() => {
                      remove.reset();
                      setConfirmingId(customer.id);
                    }}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {data && data.total > 0 && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">{t.customers.total(data.total)}</span>
          {pages > 1 && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {t.customers.previous}
              </Button>
              <span>{t.customers.pageOf(page, pages)}</span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                {t.customers.next}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
