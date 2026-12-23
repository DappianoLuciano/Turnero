import { t } from '@/shared/i18n';
import { cn } from '@/shared/lib/utils';
import { BrandMark } from '@/shared/ui/brand-mark';

const STEP_NAMES = [
  t.booking.steps.service,
  t.booking.steps.professional,
  t.booking.steps.time,
  t.booking.steps.details,
];
const ROMAN = ['I', 'II', 'III', 'IV'];

/**
 * Layout of the booking site. From lg up: a fixed "poster" column with the business and the steps, and the
 * current step on the right. On a phone, the poster shrinks to a header.
 */
export function Shell({ name, step, children }: { name?: string; step?: number; children: React.ReactNode }) {
  if (!name) {
    return (
      <main className="mx-auto flex min-h-full w-full max-w-xl flex-col justify-center gap-5 p-6">
        {children}
      </main>
    );
  }

  return (
    <div className="min-h-full lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <header className="bg-card bg-stripes relative flex flex-col gap-6 border-b px-6 pt-8 pb-7 lg:sticky lg:top-0 lg:h-screen lg:justify-between lg:border-r lg:border-b-0 lg:px-12 lg:py-14">
        <div className="flex flex-col gap-5">
          <BrandMark name={name} className="size-14 text-2xl lg:size-16" />
          <div className="flex flex-col gap-3">
            <p className="eyebrow">{t.booking.title}</p>
            <h1 className="text-5xl leading-[0.95] font-semibold text-balance lg:text-7xl">{name}</h1>
          </div>
        </div>

        {step !== undefined && (
          <ol aria-label={t.booking.progress} className="hidden flex-col gap-3 lg:flex">
            {STEP_NAMES.map((label, i) => {
              const state = i + 1 < step ? 'done' : i + 1 === step ? 'current' : 'next';
              return (
                <li
                  key={label}
                  aria-current={state === 'current' ? 'step' : undefined}
                  className={cn(
                    'flex items-baseline gap-4 text-sm transition-colors',
                    state === 'current' ? 'text-foreground' : 'text-muted-foreground',
                    state === 'next' && 'opacity-50',
                  )}
                >
                  <span
                    className={cn(
                      'font-display w-7 text-lg',
                      state === 'next' ? 'text-muted-foreground' : 'text-primary',
                    )}
                  >
                    {ROMAN[i]}
                  </span>
                  <span className={cn(state === 'current' && 'border-primary border-b pb-0.5')}>{label}</span>
                </li>
              );
            })}
          </ol>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-6 pt-8 pb-14 lg:py-16">{children}</main>
    </div>
  );
}
