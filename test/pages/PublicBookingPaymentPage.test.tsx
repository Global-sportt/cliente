/** @vitest-environment jsdom */
import {
  BOOKING_ID,
  makePendingPaymentStatus,
  makeHttp200Booking,
  makeHttp200Id,
  makeHttp200Booking2,
  makeHttp200Booking3,
} from './mocks/PublicBookingPaymentPage.mock';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { installTransport } from '../api/mocks/testTransport.mock';
import type { TransportHandler } from '../api/mocks/testTransport.mock';
import { PublicBookingPaymentPage } from '../../src/pages/PublicBookingPaymentPage';

vi.mock('../../src/components/AuthLayout', () => ({
  AuthLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../src/components/ToastProvider', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
  cleanup();
});

function renderPage(handler: TransportHandler) {
  transport = installTransport(handler);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/pagar/reserva/${BOOKING_ID}`]}>
        <Routes>
          <Route path="/pagar/reserva/:bookingId" element={<PublicBookingPaymentPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function transferRequests() {
  return (transport?.requests ?? []).filter((request) =>
    (request.url ?? '').endsWith('/transfer-instructions'),
  );
}

describe('pago público de una reserva', () => {
  it('muestra la llave solo en una transferencia pendiente', async () => {
    renderPage((config) => {
      const url = config.url ?? '';
      if (url.endsWith('/transfer-instructions')) {
        return makePendingPaymentStatus();
      }
      if (url.includes('/me/bookings/')) return makeHttp200Booking();
      return makeHttp200Id();
    });

    await waitFor(() => expect(transferRequests().length).toBe(1));
    expect(await screen.findByText(/LLAVE-REAL-9/)).toBeTruthy();
    // La página de transferencia no ofrece cobro con tarjeta.
    expect(screen.queryByText('Pago de tu reserva')).toBeNull();
  });

  it('no pide la llave en una reserva en efectivo', async () => {
    renderPage((config) => {
      const url = config.url ?? '';
      if (url.includes('/me/bookings/')) {
        return makeHttp200Booking2();
      }
      return makeHttp200Id();
    });

    await waitFor(() => expect(transport?.requests.length ?? 0).toBeGreaterThan(0));
    expect(transferRequests().length).toBe(0);
    expect(screen.queryByText(/LLAVE/)).toBeNull();
  });

  it('no pide la llave en una reserva con tarjeta pendiente', async () => {
    renderPage((config) => {
      const url = config.url ?? '';
      if (url.includes('/me/bookings/')) {
        return makeHttp200Booking3();
      }
      return makeHttp200Id();
    });

    await waitFor(() => expect(transferRequests().length).toBe(0));
    expect(await screen.findByText('Pago de tu reserva')).toBeTruthy();
  });
});
