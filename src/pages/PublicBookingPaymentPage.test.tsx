/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { installTransport } from '../api/testTransport';
import type { TransportHandler } from '../api/testTransport';
import { PublicBookingPaymentPage } from './PublicBookingPaymentPage';

const BOOKING_ID = '7d0a4b5e-0f39-4a7c-9b6e-4c1e2f3a5b6c';

vi.mock('../components/AuthLayout', () => ({
  AuthLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('../components/ToastProvider', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
  cleanup();
});

function booking(overrides: Record<string, unknown> = {}) {
  return {
    id: BOOKING_ID,
    publicCode: 'BK-123',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'user-1',
    createdByUserId: 'user-1',
    startsAt: '2026-12-20T15:00:00.000Z',
    endsAt: '2026-12-20T16:00:00.000Z',
    status: 'pending_payment',
    paymentMethod: 'transfer',
    totalMinor: '9000000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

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
    const view = renderPage((config) => {
      const url = config.url ?? '';
      if (url.endsWith('/transfer-instructions')) {
        return {
          status: 200,
          data: {
            bookingId: BOOKING_ID,
            publicCode: 'BK-123',
            paymentMethod: 'transfer',
            status: 'pending_payment',
            totalMinor: '9000000',
            currency: 'COP',
            expiresAt: null,
            transferKey: 'LLAVE-REAL-9',
          },
        };
      }
      if (url.includes('/me/bookings/')) return { status: 200, data: booking() };
      return { status: 200, data: { id: 'est-1', name: 'Sede', timezone: 'America/Bogota' } };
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
        return { status: 200, data: booking({ paymentMethod: 'cash' }) };
      }
      return { status: 200, data: { id: 'est-1', name: 'Sede', timezone: 'America/Bogota' } };
    });

    await waitFor(() => expect(transport?.requests.length ?? 0).toBeGreaterThan(0));
    expect(transferRequests().length).toBe(0);
    expect(screen.queryByText(/LLAVE/)).toBeNull();
  });

  it('no pide la llave en una reserva con tarjeta pendiente', async () => {
    renderPage((config) => {
      const url = config.url ?? '';
      if (url.includes('/me/bookings/')) {
        return { status: 200, data: booking({ paymentMethod: 'card' }) };
      }
      return { status: 200, data: { id: 'est-1', name: 'Sede', timezone: 'America/Bogota' } };
    });

    await waitFor(() => expect(transferRequests().length).toBe(0));
    expect(await screen.findByText('Pago de tu reserva')).toBeTruthy();
  });
});
