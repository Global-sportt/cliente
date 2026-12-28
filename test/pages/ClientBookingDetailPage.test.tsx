/** @vitest-environment jsdom */
import { BOOKING_ID, booking, makeCancelledCurrent } from './mocks/ClientBookingDetailPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installTransport } from '../api/mocks/testTransport.mock';
import { ClientBookingDetailPage } from '../../src/pages/ClientBookingDetailPage';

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
    current = makeCancelledCurrent();
    renderPage();

    expect(await screen.findByText(/La reserva está cancelada/)).toBeTruthy();
    expect(
      screen.queryByRole('link', { name: 'Hablar con el administrador' }),
    ).toBeNull();
  });
});
