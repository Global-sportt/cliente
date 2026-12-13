/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Booking } from '../api/bookings';
import { installTransport } from '../api/testTransport';
import { ClientBookingDetailPage } from './ClientBookingDetailPage';

const BOOKING_ID = '11111111-1111-4111-8111-111111111111';

const booking: Booking = {
  id: BOOKING_ID,
  publicCode: 'BK-1',
  establishmentId: 'e-1',
  spaceId: 's-1',
  playerId: 'p-1',
  createdByUserId: 'p-1',
  startsAt: '2026-12-20T14:00:00.000Z',
  endsAt: '2026-12-20T15:00:00.000Z',
  status: 'confirmed',
  paymentMethod: 'cash',
  totalMinor: '25000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-13T17:00:00.000Z',
  updatedAt: '2026-12-13T18:00:00.000Z',
  establishment: { id: 'e-1', name: 'Sede Norte', timezone: 'America/Bogota' },
  space: { id: 's-1', name: 'Cancha 1' },
  paymentStatus: 'pending',
};

let transport: ReturnType<typeof installTransport>;
let current = booking;

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/cuenta/reservas/${BOOKING_ID}`]}>
        <Routes>
          <Route
            path="/cuenta/reservas/:bookingId"
            element={<ClientBookingDetailPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  transport.restore();
});

beforeEach(() => {
  current = booking;
  document.cookie = 'reservas_csrf=csrf-1';
  transport = installTransport(() => ({ status: 200, data: current }));
});

describe('ClientBookingDetailPage', () => {
  it('muestra cancha, fecha, estado y pago de la reserva activa', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Reserva BK-1' })).toBeTruthy();
    expect(screen.getByText('Sede Norte')).toBeTruthy();
    expect(screen.getByText('Cancha 1')).toBeTruthy();
    expect(screen.getByText('Confirmada')).toBeTruthy();
    expect(screen.getByText(/Efectivo · Pendiente/)).toBeTruthy();
  });

  it('ofrece hablar con el administrador desde la reserva activa', async () => {
    renderPage();

    const link = await screen.findByRole('link', {
      name: 'Hablar con el administrador',
    });

    expect(link.getAttribute('href')).toBe('/cuenta/chat/e-1');
  });

  it('no ofrece el chat cuando la reserva ya terminó', async () => {
    current = { ...booking, status: 'cancelled' };
    renderPage();

    expect(await screen.findByText(/La reserva está cancelada/)).toBeTruthy();
    expect(
      screen.queryByRole('link', { name: 'Hablar con el administrador' }),
    ).toBeNull();
  });
});
