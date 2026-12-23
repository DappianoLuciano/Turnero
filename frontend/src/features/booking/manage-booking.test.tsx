import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '@/shared/i18n';
import { renderApp } from '@/test/render';
import { API, problem, server } from '@/test/server';

const m = t.booking.manage;

const cut = { id: 's1', name: 'Corte', durationMinutes: 30, price: 8500, currency: 'ARS' };
const beard = { id: 's2', name: 'Barba', durationMinutes: 20, price: 5000, currency: 'ARS' };
const lucas = { id: 'p1', name: 'Lucas', serviceIds: [cut.id, beard.id] };

const business = {
  name: 'Panny Barber',
  slug: 'demo',
  timeZone: 'America/Argentina/Buenos_Aires',
  currency: 'ARS',
  whatsAppPhone: '+5491165426547',
  address: 'Av. Siempre Viva 742',
  instagram: 'panny.barber',
};

// 10:00 and 11:30 in Buenos Aires (UTC-3).
const oldStart = '2030-01-07T13:00:00Z';
const newSlot = { startsAt: '2030-01-07T14:30:00Z', minutes: 690 };

const managed = (overrides: object = {}) => ({
  appointmentId: 'old',
  businessName: business.name,
  serviceId: cut.id,
  serviceName: cut.name,
  professionalName: lucas.name,
  customerName: 'Ana Pérez',
  startsAt: oldStart,
  endsAt: '2030-01-07T13:30:00Z',
  price: 8500,
  currency: 'ARS',
  status: 'Scheduled',
  canCancel: true,
  ...overrides,
});

function setup(booking: () => Response = () => HttpResponse.json(managed())) {
  const calls = { cancelled: [] as unknown[], tokens: [] as (string | null)[] };
  server.use(
    http.get(`${API}/api/public/demo/catalog`, () =>
      HttpResponse.json({ business, services: [cut, beard], professionals: [lucas] }),
    ),
    http.get(`${API}/api/public/demo/appointments/old`, ({ request }) => {
      calls.tokens.push(new URL(request.url).searchParams.get('token'));
      return booking();
    }),
    http.post(`${API}/api/public/demo/appointments/old/cancel`, async ({ request }) => {
      calls.cancelled.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${API}/api/public/demo/availability`, () =>
      HttpResponse.json({ date: '2030-01-07', isClosed: false, slots: [newSlot] }),
    ),
  );
  return calls;
}

beforeEach(() => localStorage.clear());

describe('the customer manages their booking from the link', () => {
  it('sees it with the business contact and cancels it', async () => {
    const calls = setup();
    renderApp('/r/demo/turno/old?t=sig');

    expect(await screen.findByRole('heading', { name: m.title })).toBeInTheDocument();
    expect(calls.tokens[0]).toBe('sig');
    expect(screen.getByText(/07\/01\/2030 · 10:00/)).toBeInTheDocument();
    expect(screen.getByText(m.status.Scheduled!)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.booking.contact.maps })).toHaveAttribute(
      'href',
      expect.stringContaining('Av.%20Siempre%20Viva%20742'),
    );
    expect(screen.getByRole('link', { name: t.booking.contact.whatsapp })).toHaveAttribute(
      'href',
      expect.stringContaining('wa.me/5491165426547'),
    );
    expect(screen.getByRole('link', { name: t.booking.contact.instagramLabel })).toHaveAttribute(
      'href',
      'https://www.instagram.com/panny.barber/',
    );

    await userEvent.click(screen.getByRole('button', { name: m.cancel }));
    await userEvent.click(screen.getByRole('button', { name: m.confirmYes }));

    expect(await screen.findByText(m.cancelled)).toBeInTheDocument();
    expect(calls.cancelled).toEqual([{ token: 'sig' }]);
  });

  it('cannot cancel close to the time: it is told to write to the business', async () => {
    setup(() => HttpResponse.json(managed({ canCancel: false })));
    renderApp('/r/demo/turno/old?t=sig');

    expect(await screen.findByText(m.tooLate)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: m.cancel })).not.toBeInTheDocument();
  });

  it('a wrong link says the booking was not found', async () => {
    setup(() => problem(404, 'appointment_not_found'));
    renderApp('/r/demo/turno/old?t=mal');

    expect(await screen.findByText(m.notFound)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: m.bookAgain })).toHaveAttribute('href', '/r/demo');
  });

  it('changes the time: books the new one with the same service and then cancels the old one', async () => {
    const calls = setup();
    let booked: unknown;
    server.use(
      http.post(`${API}/api/public/demo/appointments`, async ({ request }) => {
        booked = await request.json();
        return HttpResponse.json(
          {
            appointmentId: 'new',
            businessName: business.name,
            serviceName: cut.name,
            professionalName: lucas.name,
            customerName: 'Ana Pérez',
            startsAt: newSlot.startsAt,
            endsAt: '2030-01-07T15:00:00Z',
            price: 8500,
            currency: 'ARS',
            manageToken: 'sig-new',
          },
          { status: 201 },
        );
      }),
    );
    renderApp('/r/demo/turno/old?t=sig');

    await userEvent.click(await screen.findByRole('link', { name: m.change }));
    // Starts from the same service (and the only professional): straight to the times.
    expect(await screen.findByText(m.replacing)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: t.booking.time.slotLabel('11:30') }));
    await userEvent.type(await screen.findByLabelText(t.booking.details.name), 'Ana Pérez');
    await userEvent.type(screen.getByLabelText(t.booking.details.phone), '1155551234');
    await userEvent.click(screen.getByRole('button', { name: t.booking.details.confirm }));

    expect(await screen.findByText(t.booking.confirmed.replaced)).toBeInTheDocument();
    expect(booked).toMatchObject({ serviceId: cut.id, professionalId: lucas.id, startsAt: newSlot.startsAt });
    expect(calls.cancelled).toEqual([{ token: 'sig' }]);
    // The new booking has its own link, and the calendar events carry it and the address.
    expect(screen.getByRole('link', { name: t.booking.confirmed.manage })).toHaveAttribute(
      'href',
      '/r/demo/turno/new?t=sig-new',
    );
    expect(screen.getByRole('link', { name: t.booking.confirmed.calendar })).toHaveAttribute(
      'href',
      '/api/public/demo/appointments/new/calendar.ics?token=sig-new',
    );
    const google = new URL(
      screen.getByRole('link', { name: t.booking.confirmed.googleCalendar }).getAttribute('href') ?? '',
    );
    expect(google.searchParams.get('location')).toBe('Av. Siempre Viva 742');
    expect(google.searchParams.get('details')).toContain('/r/demo/turno/new?t=sig-new');
  });

  it('the booking page lists the upcoming bookings of this device, without the link', async () => {
    setup();
    localStorage.setItem(
      'turnero.booking.appointments',
      JSON.stringify([
        { slug: 'demo', id: 'old', token: 'sig', startsAt: oldStart },
        { slug: 'otro', id: 'x', token: 'y', startsAt: oldStart },
        { slug: 'demo', id: 'past', token: 'z', startsAt: '2020-01-01T13:00:00Z' },
      ]),
    );
    renderApp('/r/demo');

    const mine = await screen.findByRole('region', { name: t.booking.mine.title });
    expect(within(mine).getByText(/07\/01\/2030 · 10:00/)).toBeInTheDocument();
    expect(within(mine).getByText('Corte · Lucas')).toBeInTheDocument();
    expect(within(mine).getByRole('link', { name: t.booking.mine.manage })).toHaveAttribute(
      'href',
      '/r/demo/turno/old?t=sig',
    );
    // Past bookings are dropped from the device.
    expect(localStorage.getItem('turnero.booking.appointments')).not.toContain('past');
  });

  it('forgets bookings that were cancelled', async () => {
    setup(() => HttpResponse.json(managed({ status: 'Cancelled', canCancel: false })));
    localStorage.setItem(
      'turnero.booking.appointments',
      JSON.stringify([{ slug: 'demo', id: 'old', token: 'sig', startsAt: oldStart }]),
    );
    renderApp('/r/demo');

    expect(await screen.findByRole('button', { name: /Corte/ })).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem('turnero.booking.appointments')).toBeNull());
    expect(screen.queryByRole('region', { name: t.booking.mine.title })).not.toBeInTheDocument();
  });

  it('a booking opened from its link is remembered on this device', async () => {
    setup();
    renderApp('/r/demo/turno/old?t=sig');

    expect(await screen.findByRole('heading', { name: m.title })).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem('turnero.booking.appointments')).toContain('"id":"old"'));
  });
});
