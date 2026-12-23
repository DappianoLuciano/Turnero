import { ArrowLeft, Check, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { ApiError, errorMessage } from '@/shared/api/problem';
import { formatMoney } from '@/shared/format/money';
import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';
import { Shell } from './BookingShell';
import { ConfirmedStep } from './ConfirmedStep';
import { DetailsStep } from './DetailsStep';
import { MyBookings } from './MyBookings';
import { loadSavedBookings, removeSavedBooking, saveBooking, type SavedBooking } from './saved-bookings';
import { loadSavedCustomer, type SavedCustomer } from './saved-customer';
import { TimeStep } from './TimeStep';
import { WhenText } from './WhenText';
import {
  useCancelManagedBooking,
  useManagedBooking,
  usePublicCatalog,
  type BookableSlot,
  type PublicBooking,
  type PublicProfessional,
  type PublicService,
} from './booking-api';

/** `null` as the chosen professional means "any available". */
type Choice = PublicProfessional | 'any';

const TOTAL_STEPS = 4;

/** `?cambiar=<id>&t=<token>`: the customer is moving that booking; once the new one is made, it is cancelled. */
const REPLACE_PARAM = 'cambiar';

/** Public booking site of a business (/r/:slug): no login, mobile first, one decision per screen. */
export function BookingPage() {
  const { slug = '' } = useParams();
  const catalog = usePublicCatalog(slug);

  const [service, setService] = useState<PublicService | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [slot, setSlot] = useState<BookableSlot | null>(null);
  const [confirmed, setConfirmed] = useState<PublicBooking | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Read once: the saved customer of this device (null the first time or when storage is unavailable).
  const [saved, setSaved] = useState<SavedCustomer | null>(() => loadSavedCustomer());
  const [myBookings, setMyBookings] = useState<SavedBooking[]>(() => loadSavedBookings(slug));
  const [searchParams, setSearchParams] = useSearchParams();
  const replaceId = searchParams.get(REPLACE_PARAM) ?? '';
  const replaceToken = searchParams.get('t') ?? '';
  const replacing = useManagedBooking(slug, replaceId, replaceToken);
  const cancelOld = useCancelManagedBooking(slug);
  const [replaced, setReplaced] = useState<'ok' | 'failed' | null>(null);
  const [preselected, setPreselected] = useState(false);
  const oldBooking = replacing.data?.canCancel ? replacing.data : null;

  if (catalog.isPending) {
    return (
      <Shell>
        <p className="text-muted-foreground text-center">{t.app.loading}</p>
      </Shell>
    );
  }

  if (catalog.isError) {
    const notFound = catalog.error instanceof ApiError && catalog.error.status === 404;
    // 402: the business has not paid its subscription, so its public site is closed.
    const unavailable = catalog.error instanceof ApiError && catalog.error.status === 402;
    return (
      <Shell>
        {unavailable ? (
          <div className="flex flex-col gap-2 text-center">
            <h1 className="text-2xl font-semibold">{t.booking.closed.title}</h1>
            <p className="text-muted-foreground">{t.booking.closed.description}</p>
          </div>
        ) : notFound ? (
          <div className="flex flex-col gap-2 text-center">
            <h1 className="text-2xl font-semibold">{t.booking.notFound.title}</h1>
            <p className="text-muted-foreground">{t.booking.notFound.description}</p>
          </div>
        ) : (
          <p role="alert" className="text-destructive text-center text-sm">
            {errorMessage(catalog.error)}
          </p>
        )}
      </Shell>
    );
  }

  const { business, services, professionals } = catalog.data;
  const eligible = (s: PublicService) => professionals.filter((p) => p.serviceIds.includes(s.id));

  const stopReplacing = () => setSearchParams({}, { replace: true });

  const reset = () => {
    setMyBookings(loadSavedBookings(slug));
    setService(null);
    setChoice(null);
    setSlot(null);
    setConfirmed(null);
    setNotice(null);
    setReplaced(null);
  };

  const pickService = (picked: PublicService) => {
    setNotice(null);
    setService(picked);
    const options = eligible(picked);
    // With a single professional there is nothing to choose.
    setChoice(options.length === 1 ? (options[0] ?? null) : null);
  };

  // Moving a booking: start from its service (once, as soon as it is known).
  if (oldBooking && !preselected) {
    setPreselected(true);
    const old = services.find((s) => s.id === oldBooking.serviceId);
    if (old && !service) pickService(old);
  }

  const step = confirmed ? 0 : !service ? 1 : !choice ? 2 : !slot ? 3 : 4;

  const back = () => {
    setNotice(null);
    if (step === 4) setSlot(null);
    else if (step === 3) {
      // If the professional step was skipped, go back to the services.
      setChoice(null);
      if (service && eligible(service).length === 1) setService(null);
    } else if (step === 2) setService(null);
  };

  const professionalIds =
    service && choice ? (choice === 'any' ? eligible(service).map((p) => p.id) : [choice.id]) : [];
  const professionalName = (id: string) => professionals.find((p) => p.id === id)?.name ?? '';

  return (
    <Shell name={business.name} step={confirmed ? TOTAL_STEPS + 1 : step}>
      {saved && !confirmed && (
        <p className="eyebrow">{t.booking.welcomeBack(saved.name.trim().split(/\s+/)[0] ?? saved.name)}</p>
      )}

      {oldBooking && !confirmed && (
        <div className="frame-gold bg-card m-1.5 flex flex-col gap-2 p-4 text-sm">
          <p>
            {t.booking.manage.replacing}{' '}
            <strong className="font-medium">
              <WhenText startsAt={oldBooking.startsAt} timeZone={business.timeZone} />
            </strong>
          </p>
          <p className="text-muted-foreground">{t.booking.manage.replacingPick}</p>
          <button
            type="button"
            className="text-primary self-start text-xs tracking-[0.18em] uppercase underline-offset-4 hover:underline"
            onClick={() => {
              reset();
              stopReplacing();
            }}
          >
            {t.booking.manage.keepOld}
          </button>
        </div>
      )}

      {!confirmed && (
        <div className="flex items-center justify-between gap-2 border-b pb-3">
          {step > 1 ? (
            <Button size="lg" className="h-11 px-5 text-sm tracking-[0.14em] uppercase" onClick={back}>
              <ArrowLeft className="size-5" />
              {t.booking.back}
            </Button>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground text-xs tracking-[0.18em] uppercase">
            {t.booking.step(step, TOTAL_STEPS)}
          </span>
        </div>
      )}

      {(step === 2 || step === 3) && service && (
        <Selection
          service={service}
          professional={
            step === 3 ? (choice === 'any' ? t.booking.anyProfessional : choice?.name) : undefined
          }
          onChangeService={() => {
            setNotice(null);
            setSlot(null);
            setChoice(null);
            setService(null);
          }}
          onChangeProfessional={
            step === 3 && eligible(service).length > 1
              ? () => {
                  setNotice(null);
                  setChoice(null);
                }
              : undefined
          }
        />
      )}

      {notice && (
        <p role="alert" className="text-destructive border-l-2 border-current py-1 pl-3 text-sm">
          {notice}
        </p>
      )}

      {confirmed ? (
        <ConfirmedStep
          slug={slug}
          booking={confirmed}
          business={business}
          replaced={replaced}
          onAnother={reset}
        />
      ) : services.length === 0 ? (
        <p className="text-muted-foreground">{t.booking.nothingToBook}</p>
      ) : step === 1 ? (
        <section aria-label={t.booking.steps.service} className="flex flex-col gap-2">
          {!oldBooking && myBookings.length > 0 && (
            <div className="mb-6">
              <MyBookings slug={slug} timeZone={business.timeZone} saved={myBookings} />
            </div>
          )}
          <h2 className="text-3xl">{t.booking.steps.service}</h2>
          <ul className="divide-border flex flex-col divide-y">
            {services.map((s, i) => (
              <li key={s.id} className="rise" style={{ '--i': i } as React.CSSProperties}>
                <OptionButton onClick={() => pickService(s)}>
                  <span className="flex items-baseline gap-3">
                    <span className="font-display group-hover:text-primary text-xl font-medium transition-colors">
                      {s.name}
                    </span>
                    <span className="leader" aria-hidden />
                    <span className="font-display text-primary text-xl font-semibold tabular-nums">
                      {formatMoney(s.price, s.currency)}
                    </span>
                  </span>
                  <span className="text-muted-foreground text-xs tracking-[0.18em] uppercase">
                    {t.booking.minutes(s.durationMinutes)}
                  </span>
                </OptionButton>
              </li>
            ))}
          </ul>
        </section>
      ) : step === 2 && service ? (
        <section aria-label={t.booking.steps.professional} className="flex flex-col gap-2">
          <h2 className="text-3xl">{t.booking.steps.professional}</h2>
          <ul className="divide-border flex flex-col divide-y">
            <li>
              <ChoiceRow
                title={t.booking.anyProfessional}
                hint={t.booking.anyProfessionalHint}
                onClick={() => setChoice('any')}
              />
            </li>
            {eligible(service).map((p) => (
              <li key={p.id}>
                <ChoiceRow title={p.name} onClick={() => setChoice(p)} />
              </li>
            ))}
          </ul>
        </section>
      ) : step === 3 && service ? (
        <TimeStep
          slug={slug}
          timeZone={business.timeZone}
          service={service}
          professionalIds={professionalIds}
          onPick={(picked) => {
            setNotice(null);
            setSlot(picked);
          }}
        />
      ) : step === 4 && service && slot ? (
        <DetailsStep
          slug={slug}
          timeZone={business.timeZone}
          service={service}
          slot={slot}
          professionalName={professionalName(slot.professionalId)}
          saved={saved}
          onForget={() => setSaved(null)}
          onUnavailable={() => {
            setSlot(null);
            setNotice(t.booking.unavailable);
          }}
          onBooked={(booking, customer) => {
            setSaved(customer);
            setConfirmed(booking);
            saveBooking({
              slug,
              id: booking.appointmentId,
              token: booking.manageToken,
              startsAt: booking.startsAt,
            });
            if (oldBooking) {
              cancelOld.mutate(
                { id: oldBooking.appointmentId, token: replaceToken },
                {
                  onSuccess: () => {
                    removeSavedBooking(oldBooking.appointmentId);
                    setReplaced('ok');
                  },
                  onError: () => setReplaced('failed'),
                  onSettled: stopReplacing,
                },
              );
            }
          }}
        />
      ) : null}
    </Shell>
  );
}

function ChoiceRow({ title, hint, onClick }: { title: string; hint?: string; onClick: () => void }) {
  return (
    <OptionButton onClick={onClick}>
      <span className="font-display group-hover:text-primary text-xl font-medium transition-colors">
        {title}
      </span>
      {hint && <span className="text-muted-foreground text-sm">{hint}</span>}
    </OptionButton>
  );
}

/**
 * A row that is chosen with one tap: gold bar on the left and a framed arrow on the right, so it reads as a
 * selectable option (hover, keyboard focus and the press on a phone all light it up).
 */
function OptionButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className="group hover:bg-accent/30 focus-visible:bg-accent/40 active:bg-accent/50 relative flex w-full items-center gap-4 py-5 pr-1 pl-4 text-left transition-colors outline-none"
      onClick={onClick}
    >
      <span
        aria-hidden
        className="bg-primary absolute inset-y-3 left-0 w-0.5 origin-center scale-y-0 transition-transform group-hover:scale-y-100 group-focus-visible:scale-y-100 group-active:scale-y-100"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-1">{children}</span>
      <span
        aria-hidden
        className="border-primary/60 text-primary group-hover:bg-primary group-hover:text-primary-foreground group-focus-visible:bg-primary group-focus-visible:text-primary-foreground group-active:bg-primary group-active:text-primary-foreground flex size-9 shrink-0 items-center justify-center border transition-colors"
      >
        <ChevronRight className="size-5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}

/** What the customer already chose, with a way to change it, shown above the next decision. */
function Selection({
  service,
  professional,
  onChangeService,
  onChangeProfessional,
}: {
  service: PublicService;
  professional?: string;
  onChangeService: () => void;
  onChangeProfessional?: () => void;
}) {
  return (
    <section
      aria-label={t.booking.selection.label}
      className="frame-gold bg-card m-1.5 flex flex-col gap-3 p-4 text-sm"
    >
      <span className="eyebrow">{t.booking.selection.label}</span>
      <SelectionLine onChange={onChangeService} changeLabel={t.booking.selection.changeService}>
        <span className="font-display text-lg font-medium">{service.name}</span>
        <span className="text-muted-foreground">
          {t.booking.minutes(service.durationMinutes)} · {formatMoney(service.price, service.currency)}
        </span>
      </SelectionLine>
      {professional && (
        <SelectionLine onChange={onChangeProfessional} changeLabel={t.booking.selection.changeProfessional}>
          <span className="font-display text-lg font-medium">{professional}</span>
        </SelectionLine>
      )}
    </section>
  );
}

function SelectionLine({
  onChange,
  changeLabel,
  children,
}: {
  onChange?: () => void;
  changeLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center">
        <Check className="size-4" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">{children}</span>
      {onChange && (
        <button
          type="button"
          aria-label={changeLabel}
          className="text-primary shrink-0 text-xs tracking-[0.18em] uppercase underline-offset-4 outline-none hover:underline focus-visible:underline"
          onClick={onChange}
        >
          {t.booking.selection.change}
        </button>
      )}
    </div>
  );
}
