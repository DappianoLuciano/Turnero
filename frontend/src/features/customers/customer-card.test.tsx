import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { t } from '@/shared/i18n';
import { renderApp } from '@/test/render';
import { API, server, sessionFixture } from '@/test/server';

const business = {
  id: sessionFixture.user.businessId,
  name: 'Barbería Demo',
  slug: 'demo',
  timeZone: 'America/Argentina/Buenos_Aires',
  currency: 'ARS',
  whatsAppPhone: null,
  address: null,
  instagram: null,
};

const ana = {
  id: '00000000-0000-7000-8000-0000000000c1',
  name: 'Ana Pérez',
  phone: '+5491155551234',
  email: null,
  notes: 'Degradé bajo, tijera arriba',
  isArchived: false,
  lastVisitAt: '2026-10-01T13:00:00Z',
  visits: 2,
  nextAppointmentAt: null,
};

const appointment = (id: string, status: string, startsAt: string, price: number) => ({
  id,
  customerId: ana.id,
  customerName: ana.name,
  professionalId: 'p1',
  professionalName: 'Lucas',
  serviceId: 's1',
  serviceName: 'Corte',
  startsAt,
  endsAt: startsAt,
  status,
  price,
  currency: 'ARS',
  notes: null,
});

function signedIn() {
  server.use(
    http.post(`${API}/api/auth/refresh`, () => HttpResponse.json(sessionFixture)),
    http.get(`${API}/api/businesses/current`, () => HttpResponse.json(business)),
  );
}

describe('customers who have not come for a while', () => {
  it('filters by days since the last visit and shows it on each row', async () => {
    signedIn();
    const asked: (string | null)[] = [];
    server.use(
      http.get(`${API}/api/customers`, ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('inactiveDays'));
        return HttpResponse.json({ items: [ana], total: 1, page: 1, pageSize: 25 });
      }),
    );
    renderApp('/app/customers');

    expect(
      await screen.findByText(/Última visita: hace \d+ días \(01\/10\/2026\) · 2 visitas/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.customers.filters.inactive(30) }));

    expect(await screen.findByText(t.customers.inactiveHint)).toBeInTheDocument();
    expect(asked).toEqual([null, '30']);
    expect(screen.getByRole('button', { name: t.customers.filters.inactive(30) })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('customer card', () => {
  it('shows visits, the total spent on completed appointments, notes and the history', async () => {
    signedIn();
    server.use(
      http.get(`${API}/api/customers/${ana.id}`, () => HttpResponse.json(ana)),
      http.get(`${API}/api/customers/${ana.id}/appointments`, () =>
        HttpResponse.json([
          appointment('a3', 'Cancelled', '2026-11-20T13:00:00Z', 9000),
          appointment('a2', 'Completed', '2026-10-01T13:00:00Z', 8500),
          appointment('a1', 'Completed', '2026-09-01T13:00:00Z', 8000),
        ]),
      ),
    );
    renderApp(`/app/customers/${ana.id}`);

    expect(await screen.findByRole('heading', { name: ana.name })).toBeInTheDocument();
    expect(screen.getByText(ana.notes)).toBeInTheDocument();
    const spent = screen.getByText(t.customers.card.spent).parentElement!;
    // Only completed appointments count: 8.500 + 8.000.
    expect(await within(spent).findByText(/16\.500,00/)).toBeInTheDocument();
    const history = await screen.findByRole('list', { name: t.customers.card.history });
    expect(within(history).getAllByRole('listitem')).toHaveLength(3);
    expect(within(history).getByText(t.agenda.status.Cancelled)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.customers.card.whatsapp })).toHaveAttribute(
      'href',
      expect.stringContaining('wa.me/5491155551234'),
    );
  });
});
