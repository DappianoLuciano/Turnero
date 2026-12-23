import { t } from '@/shared/i18n';
import { formatDate, toLocal, todayIn } from '@/shared/time/business-time';

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/** Whole days between the business's today and the day of `instant` (both in the business time zone). */
export function daysSince(instant: string, timeZone: string, now: Date = new Date()): number {
  return Math.round(dayNumber(todayIn(timeZone, now)) - dayNumber(toLocal(instant, timeZone).date));
}

/** "Última visita: hace 12 días (08/12/2026)" or "Todavía no vino". */
export function lastVisitText(lastVisitAt: string | null | undefined, timeZone: string, now?: Date): string {
  if (!lastVisitAt) return t.customers.neverVisited;
  const days = daysSince(lastVisitAt, timeZone, now);
  return t.customers.lastVisit(
    `${t.customers.daysAgo(days)} (${formatDate(toLocal(lastVisitAt, timeZone).date)})`,
  );
}
