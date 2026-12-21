import { describe, expect, it } from 'vitest';
import { googleCalendarLink } from './calendar';

const event = {
  title: 'Corte en Panny Barber',
  details: 'Con Agustín · $ 14.000',
  startsAt: '2030-01-07T13:00:00Z',
  endsAt: '2030-01-07T13:45:00.000Z',
  location: 'Av. Siempre Viva 742',
};

describe('calendar', () => {
  it('builds a Google Calendar link in UTC with the place', () => {
    const url = new URL(googleCalendarLink(event));
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe('Corte en Panny Barber');
    expect(url.searchParams.get('dates')).toBe('20300107T130000Z/20300107T134500Z');
    expect(url.searchParams.get('location')).toBe('Av. Siempre Viva 742');
  });
});
