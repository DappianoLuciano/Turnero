/**
 * Bookings made (or opened with their link) on this device, so the customer finds them again on the booking page
 * without keeping the link: only their id and the link's signature are stored, in localStorage. Like
 * saved-customer, every access is guarded: without storage the page works, just without "your bookings".
 */
const KEY = 'turnero.booking.appointments';
const MAX = 10;

export interface SavedBooking {
  slug: string;
  id: string;
  token: string;
  startsAt: string;
}

function readAll(): SavedBooking[] {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    const value: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(value)
      ? value.filter(
          (b): b is SavedBooking =>
            typeof b === 'object' &&
            b !== null &&
            typeof b.slug === 'string' &&
            typeof b.id === 'string' &&
            typeof b.token === 'string' &&
            typeof b.startsAt === 'string',
        )
      : [];
  } catch {
    return [];
  }
}

function writeAll(bookings: SavedBooking[]): void {
  try {
    if (bookings.length === 0) globalThis.localStorage?.removeItem(KEY);
    else globalThis.localStorage?.setItem(KEY, JSON.stringify(bookings));
  } catch {
    // Storage full or blocked: nothing else depends on it.
  }
}

/** Upcoming bookings of this business saved on this device, soonest first. Past ones are dropped. */
export function loadSavedBookings(slug: string, now: Date = new Date()): SavedBooking[] {
  const all = readAll();
  const upcoming = all.filter((b) => Date.parse(b.startsAt) > now.getTime());
  if (upcoming.length !== all.length) writeAll(upcoming);
  return upcoming.filter((b) => b.slug === slug).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function saveBooking(booking: SavedBooking): void {
  const others = readAll().filter((b) => b.id !== booking.id);
  writeAll([...others, booking].slice(-MAX));
}

export function removeSavedBooking(id: string): void {
  const all = readAll();
  const kept = all.filter((b) => b.id !== id);
  if (kept.length !== all.length) writeAll(kept);
}

/** "No soy yo": a shared phone should not show someone else's bookings. */
export function forgetSavedBookings(): void {
  writeAll([]);
}
