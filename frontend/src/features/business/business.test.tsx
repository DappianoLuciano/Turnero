import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { t } from '@/shared/i18n';
import { renderApp } from '@/test/render';
import { API, server, sessionFixture } from '@/test/server';

const business = {
  id: sessionFixture.user.businessId,
  name: 'Panny Barber',
  slug: 'panny-barber',
  timeZone: 'America/Argentina/Buenos_Aires',
  currency: 'ARS',
  whatsAppPhone: null,
  address: null,
  instagram: null,
};

function signedInAs(role: 'Owner' | 'Staff') {
  server.use(
    http.post(`${API}/api/auth/refresh`, () =>
      HttpResponse.json({ ...sessionFixture, user: { ...sessionFixture.user, role } }),
    ),
    http.get(`${API}/api/businesses/current`, () => HttpResponse.json(business)),
  );
}

describe('my business page', () => {
  it('lets the owner save the WhatsApp, address and Instagram customers see', async () => {
    signedInAs('Owner');
    let sent: unknown;
    server.use(
      http.put(`${API}/api/businesses/current`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...business, ...(sent as object) });
      }),
    );
    renderApp('/app/business');

    await userEvent.type(await screen.findByLabelText(t.business.whatsapp), '+54 9 11 6542-6547');
    await userEvent.type(screen.getByLabelText(t.business.address), 'Av. Siempre Viva 742');
    await userEvent.type(screen.getByLabelText(t.business.instagram), 'https://instagram.com/panny.barber/');
    expect(screen.getByRole('link', { name: t.business.openMaps })).toHaveAttribute(
      'href',
      expect.stringContaining('Av.%20Siempre%20Viva%20742'),
    );
    await userEvent.click(screen.getByRole('button', { name: t.business.save }));

    expect(await screen.findByText(t.business.saved)).toBeInTheDocument();
    expect(sent).toEqual({
      name: 'Panny Barber',
      whatsAppPhone: '+54 9 11 6542-6547',
      address: 'Av. Siempre Viva 742',
      instagram: 'panny.barber',
    });
  });

  it('validates in Spanish', async () => {
    signedInAs('Owner');
    renderApp('/app/business');

    await userEvent.type(await screen.findByLabelText(t.business.instagram), 'no válido!');
    await userEvent.click(screen.getByRole('button', { name: t.business.save }));

    expect(await screen.findByText(t.business.validation.instagramInvalid)).toBeInTheDocument();
  });

  it('is read-only for staff', async () => {
    signedInAs('Staff');
    renderApp('/app/business');

    expect(await screen.findByText(t.business.ownerOnly)).toBeInTheDocument();
    expect(screen.getByLabelText(t.business.name)).toBeDisabled();
    expect(screen.queryByRole('button', { name: t.business.save })).not.toBeInTheDocument();
  });
});
