import { describe, expect, it } from 'vitest';
import { googleCalendarLink, icsFile } from './calendar';

const event = {
  id: 'a1',
  title: 'Corte en Panny Barber',
  details: 'Con Agustín, $ 14.000; pago en el local.\nTe esperamos',
  startsAt: '2030-01-07T13:00:00Z',
  endsAt: '2030-01-07T13:45:00.000Z',
  reminderMinutes: 120,
};

describe('calendar', () => {
  it('writes an iCalendar event in UTC with a reminder and escaped text', () => {
    const ics = icsFile(event, new Date('2029-12-01T10:00:00Z'));
    const lines = ics.split('\r\n');
    expect(lines).toContain('UID:a1@turnero');
    expect(lines).toContain('DTSTAMP:20291201T100000Z');
    expect(lines).toContain('DTSTART:20300107T130000Z');
    expect(lines).toContain('DTEND:20300107T134500Z');
    expect(lines).toContain('DESCRIPTION:Con Agustín\\, $ 14.000\\; pago en el local.\\nTe esperamos');
    expect(lines).toContain('TRIGGER:-PT120M');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('builds a Google Calendar link with the same times', () => {
    const url = new URL(googleCalendarLink(event));
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe('Corte en Panny Barber');
    expect(url.searchParams.get('dates')).toBe('20300107T130000Z/20300107T134500Z');
  });
});
