/**
 * "Add to Google Calendar" link, without accounts or APIs. The phone's own calendar gets an .ics file served by
 * the API (Safari on iPhone does not open one built in the browser). Times go in UTC, so every calendar shows them
 * in its own zone.
 */

export interface CalendarEvent {
  title: string;
  details: string;
  startsAt: string;
  endsAt: string;
  /** Address of the place, when known. */
  location?: string | null;
}

/** 2030-01-07T13:00:00Z → 20300107T130000Z */
const stamp = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

export function googleCalendarLink(event: CalendarEvent): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${stamp(event.startsAt)}/${stamp(event.endsAt)}`,
    details: event.details,
    ...(event.location ? { location: event.location } : {}),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
