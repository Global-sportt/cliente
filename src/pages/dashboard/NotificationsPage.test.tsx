/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookingNotice } from '../../api/bookingNotices';
import { installTransport } from '../../api/testTransport';
import { ToastProvider } from '../../components/ToastProvider';
import { NotificationsPage } from './NotificationsPage';

const venue = vi.hoisted(() => ({
  establishmentId: 'est-1' as string | null,
  pendingEstablishments: false,
  timeZone: 'America/Bogota' as string | null,
  bookings: [] as Array<{ id: string; status: string }>,
}));

const refetchBookings = vi.hoisted(() => vi.fn(() => Promise.resolve()));

vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    venues: [],
    establishmentId: venue.establishmentId,
  }),
}));

vi.mock('../../dashboard/useVenueData', () => ({
  useVenueData: () => ({
    establishmentId: venue.establishmentId,
    pendingEstablishments: venue.pendingEstablishments,
    timeZone: venue.timeZone,
    detail: { isPending: false, isError: false, error: null },
    bookings: {
      data: venue.bookings,
      isFetching: false,
      refetch: refetchBookings,
    },
    venues: [],
  }),
  selectEstablishment: vi.fn(),
}));

vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({ requirePermission: () => true }),
}));

vi.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));

afterEach(cleanup);

const notice: BookingNotice = {
  id: 'notice-1',
  kind: 'created',
  status: 'delivered',
  attempts: 1,
  failureReason: null,
  nextAttemptAt: null,
  establishmentId: 'est-1',
  bookingId: 'bk-1',
  bookingPublicCode: 'BK-1',
  space: { id: 'space-1', name: 'Cancha 1' },
  client: { id: 'player-1', displayName: 'Ana' },
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  totalMinor: '4500000',
  currency: 'COP',
  paymentMethod: 'cash',
  recipient: { role: 'staff', status: 'delivered', readAt: null },
  createdAt: '2026-12-04T19:00:00.000Z',
};

const booking = {
  id: 'bk-1',
  publicCode: 'BK-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
  createdByUserId: 'user-1',
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'pending_payment' as const,
  paymentMethod: 'cash' as const,
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-04T19:00:00.000Z',
  updatedAt: '2026-12-04T19:00:00.000Z',
};

let transport: ReturnType<typeof installTransport>;

function LocationProbe() {
  const { pathname, search } = useLocation();
  return <p data-testid="location">{`${pathname}${search}`}</p>;
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const renderTree = () => (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/panel/notificaciones']}>
          <NotificationsPage />
          <LocationProbe />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
  const view = render(renderTree());
  return {
    rerenderPage: () => view.rerender(renderTree()),
  };
}

describe('NotificationsPage', () => {
  beforeEach(() => {
    venue.establishmentId = 'est-1';
    venue.pendingEstablishments = false;
    venue.timeZone = 'America/Bogota';
    venue.bookings = [{ id: 'bk-1', status: 'pending_payment' }];
    refetchBookings.mockClear();
    window.localStorage.clear();
    vi.stubEnv('VITE_PAYMENT_FLOW_MOCK', '0');
    document.cookie = 'reservas_csrf=csrf-1';
    transport = installTransport((config) => {
      if (config.url?.endsWith('/read')) {
        return {
          status: 200,
          data: { noticeId: 'notice-1', readAt: '2026-12-13T10:05:00.000Z' },
        };
      }
      if (config.url?.endsWith('/booking-notices')) {
        return { status: 200, data: [notice] };
      }
      return { status: 200, data: booking };
    });
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllEnvs();
  });

  it('lista los avisos de la sede y abre la reserva', async () => {
    renderPage();

    expect(await screen.findByText(/Reserva nueva · Cancha 1/)).toBeTruthy();
    expect(screen.getByText('Ana · BK-1 · $ 45.000')).toBeTruthy();
    expect(screen.getByText('Pendiente de pago')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Reserva nueva/ }));

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(await screen.findByText('Aprobar reserva')).toBeTruthy();
  });

  it('persiste el leído en la API al abrirlo y lo refleja sin borrar el aviso', async () => {
    renderPage();

    const row = await screen.findByRole('button', {
      name: /Aviso sin leer: Reserva nueva/,
    });
    fireEvent.click(row);
    expect(await screen.findByRole('dialog')).toBeTruthy();

    await waitFor(() =>
      expect(
        transport.requests.some(
          (request) =>
            request.url?.endsWith('/booking-notices/notice-1/read') &&
            request.method === 'post',
        ),
      ).toBe(true),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
      ).toBeNull(),
    );
    expect(screen.getByText(/Reserva nueva · Cancha 1/)).toBeTruthy();
  });

  it('no vuelve a marcar un aviso que ya trae readAt', async () => {
    transport.setHandler((config) => {
      if (config.url?.endsWith('/booking-notices')) {
        return {
          status: 200,
          data: [
            {
              ...notice,
              recipient: {
                ...notice.recipient,
                readAt: '2026-12-12T09:00:00.000Z',
              },
            },
          ],
        };
      }
      if (config.url?.endsWith('/read')) {
        return {
          status: 200,
          data: { noticeId: 'notice-1', readAt: '2026-12-13T10:05:00.000Z' },
        };
      }
      return { status: 200, data: booking };
    });
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: /Reserva nueva · Cancha 1/ }),
    );
    expect(await screen.findByRole('dialog')).toBeTruthy();

    expect(
      transport.requests.some((request) => request.url?.endsWith('/read')),
    ).toBe(false);
  });

  it('navega a la reserva desde el aviso', async () => {
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: /Reserva nueva · Cancha 1/ }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Ver reserva' }));

    expect((await screen.findByTestId('location')).textContent).toBe(
      '/panel/reservas?reserva=bk-1',
    );
  });

  it('conserva el historial aunque la reserva ya no esté en el listado', async () => {
    venue.bookings = [{ id: 'bk-1', status: 'cancelled' }];
    renderPage();

    expect(await screen.findByText(/Reserva nueva · Cancha 1/)).toBeTruthy();
  });

  it('distingue el aviso de cancelación del de alta', async () => {
    const cancelled: BookingNotice = {
      ...notice,
      id: 'notice-2',
      kind: 'cancelled',
      status: 'delivered',
    };
    transport.setHandler((config) =>
      config.url?.endsWith('/booking-notices')
        ? { status: 200, data: [notice, cancelled] }
        : { status: 200, data: booking },
    );
    renderPage();

    expect(await screen.findByText(/Reserva cancelada · Cancha 1/)).toBeTruthy();
    expect(screen.getByText(/Reserva nueva · Cancha 1/)).toBeTruthy();
  });

  it('muestra el estado vacío cuando no hay avisos', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));
    renderPage();

    expect(
      await screen.findByText(/No hay avisos de reservas para esta sede/),
    ).toBeTruthy();
  });

  it('muestra el error de la API y permite reintentar', async () => {
    transport.setHandler(() => ({
      status: 400,
      data: { status: 400, code: 'BAD_REQUEST', message: 'No disponible' },
    }));
    renderPage();

    expect(await screen.findByText('No disponible')).toBeTruthy();

    transport.setHandler(() => ({ status: 200, data: [notice] }));
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText(/Reserva nueva · Cancha 1/)).toBeTruthy();
  });

  it('actualiza avisos y estados de reservas con el botón', async () => {
    renderPage();

    await screen.findByText(/Reserva nueva · Cancha 1/);
    const before = transport.requests.filter((request) =>
      request.url?.endsWith('/booking-notices'),
    ).length;

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    await waitFor(() => expect(refetchBookings).toHaveBeenCalled());
    await waitFor(() =>
      expect(
        transport.requests.filter((request) =>
          request.url?.endsWith('/booking-notices'),
        ).length,
      ).toBeGreaterThan(before),
    );
  });

  it('cierra el diálogo cuando cambia la sede activa', async () => {
    const { rerenderPage } = renderPage();

    await screen.findByText(/Reserva nueva · Cancha 1/);
    fireEvent.click(screen.getByRole('button', { name: /Reserva nueva/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();

    venue.establishmentId = 'est-2';
    rerenderPage();

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('explica cuando no hay una sede activa', async () => {
    venue.establishmentId = null;
    renderPage();

    expect(
      await screen.findByText('No administras una sede activa.'),
    ).toBeTruthy();
    expect(
      transport.requests.some((request) =>
        request.url?.includes('/booking-notices'),
      ),
    ).toBe(false);
  });
});
