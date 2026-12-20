/**
 * "Add to calendar" without accounts or APIs: an iCalendar file (Apple Calendar, Android, Outlook open it) and a
 * Google Calendar link. Times go in UTC, so every calendar shows them in its own zone.
 */

export interface CalendarEvent {
  id: string;
  title: string;
  details: string;
  startsAt: string;
  endsAt: string;
  /** Address of the place, when known. */
  location?: string | null;
  /** Minutes before the start for the reminder of the .ics file. */
  reminderMinutes?: number;
}

/** 2030-01-07T13:00:00Z → 20300107T130000Z */
const stamp = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/** RFC 5545 text: backslash, semicolon, comma and line breaks are escaped. */
const text = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

export function icsFile(event: CalendarEvent, now: Date = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Turnero//Reservas//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.id}@turnero`,
    `DTSTAMP:${stamp(now.toISOString())}`,
    `DTSTART:${stamp(event.startsAt)}`,
    `DTEND:${stamp(event.endsAt)}`,
    `SUMMARY:${text(event.title)}`,
    `DESCRIPTION:${text(event.details)}`,
    ...(event.location ? [`LOCATION:${text(event.location)}`] : []),
    ...(event.reminderMinutes
      ? [
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${text(event.title)}`,
          `TRIGGER:-PT${event.reminderMinutes}M`,
          'END:VALARM',
        ]
      : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.join('\r\n')}\r\n`;
}

/** Link that downloads the .ics file (the phone offers to add it to its calendar). */
export const icsHref = (event: CalendarEvent, now?: Date) =>
  `data:text/calendar;charset=utf-8,${encodeURIComponent(icsFile(event, now))}`;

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
