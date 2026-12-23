import { cn } from '@/shared/lib/utils';

/** Up to two initials: "Panny Barber" → "PB", "Turnero" → "T". */
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

/** Serif monogram in a double gold frame: the logo of the business (panel, login and booking site). */
export function BrandMark({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'frame-gold text-primary font-display inline-flex size-10 shrink-0 items-center justify-center text-base font-semibold tracking-tight [outline-offset:3px]',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
