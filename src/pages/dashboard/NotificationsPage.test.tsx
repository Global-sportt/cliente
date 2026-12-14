/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookingNotice } from '../../api/bookingNotices';
import { login, logout } from '../../api/client';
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

const canReadShifts = vi.hoisted(() => ({ shiftRead: true, dayClose: true }));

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
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'shift:read'
        ? canReadShifts.shiftRead
        : code === 'day:close'
          ? canReadShifts.dayClose
          : true,
  }),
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

const dayCloseNotice = {
  id: 'close-1',
  date: '2026-12-12',
  establishmentId: 'est-1',
  title: 'Cierre del 2026-12-12',
  body: '12 reservas · 1 no-show · 0 canceladas · $ 450.000',
  url: '/establecimientos/est-1/cierres/2026-12-12',
  createdAt: '2026-12-13T04:05:00.000Z',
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

const cancelledNotice: BookingNotice = {
  ...notice,
  id: 'notice-2',
  kind: 'cancelled',
  bookingId: 'bk-2',
  recipient: {
    role: 'staff',
    status: 'delivered',
    readAt: '2026-12-12T09:00:00.000Z',
  },
};

const otherCancelledNotice: BookingNotice = {
  ...cancelledNotice,
  id: 'notice-3',
  bookingId: 'bk-3',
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
    client,
    rerenderPage: () => view.rerender(renderTree()),
  };
}

describe('NotificationsPage', () => {
  beforeEach(() => {
    venue.establishmentId = 'est-1';
    venue.pendingEstablishments = false;
    venue.timeZone = 'America/Bogota';
    venue.bookings = [{ id: 'bk-1', status: 'pending_payment' }];
    canReadShifts.shiftRead = true;
    canReadShifts.dayClose = true;
    refetchBookings.mockClear();
    window.localStorage.clear();
    vi.stubEnv('VITE_PAYMENT_FLOW_MOCK', '0');
    document.cookie = 'reservas_csrf=csrf-1';
    transport = installTransport((config) => {
      if (config.url?.endsWith('/day-close-notices')) {
        return { status: 200, data: { items: [dayCloseNotice] } };
      }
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
    transport.setHandler((config) =>
      config.url?.endsWith('/day-close-notices')
        ? { status: 200, data: { items: [] } }
        : {
            status: 400,
            data: { status: 400, code: 'BAD_REQUEST', message: 'No disponible' },
          },
    );
    renderPage();

    expect(await screen.findByText('No disponible')).toBeTruthy();

    transport.setHandler((config) =>
      config.url?.endsWith('/day-close-notices')
        ? { status: 200, data: { items: [] } }
        : { status: 200, data: [notice] },
    );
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

  it('muestra el cierre de la sede y abre el detalle del día', async () => {
    renderPage();

    expect(await screen.findByText('Cierre del 2026-12-12')).toBeTruthy();
    expect(
      screen.getByText('12 reservas · 1 no-show · 0 canceladas · $ 450.000'),
    ).toBeTruthy();
    expect(screen.getByTestId('day-close-summary').textContent).toBe(
      '1 cierre recibido',
    );
    // La lectura de reservas sigue intacta junto al bloque de cierres.
    expect(await screen.findByText(/Reserva nueva · Cancha 1/)).toBeTruthy();

    fireEvent.click(
      screen.getByRole('link', { name: /Ver el cierre del 12 de dic/ }),
    );

    expect((await screen.findByTestId('location')).textContent).toBe(
      '/establecimientos/est-1/cierres/2026-12-12',
    );
  });

  it('conserva los avisos de reservas cuando fallan los cierres', async () => {
    transport.setHandler((config) => {
      if (config.url?.endsWith('/day-close-notices')) {
        return {
          status: 400,
          data: {
            status: 400,
            code: 'BAD_REQUEST',
            message: 'Los cierres no están disponibles',
          },
        };
      }
      if (config.url?.endsWith('/booking-notices')) {
        return { status: 200, data: [notice] };
      }
      return { status: 200, data: booking };
    });
    renderPage();

    expect(
      await screen.findByText('Los cierres no están disponibles'),
    ).toBeTruthy();
    expect(await screen.findByText(/Reserva nueva · Cancha 1/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Reintentar cierres' }),
    ).toBeTruthy();
  });

  it('no consulta los cierres sin day:close', async () => {
    canReadShifts.dayClose = false;
    renderPage();

    expect(await screen.findByText(/Reserva nueva · Cancha 1/)).toBeTruthy();
    expect(screen.queryByText('Cierres del día')).toBeNull();
    expect(
      transport.requests.some((request) =>
        request.url?.includes('/day-close-notices'),
      ),
    ).toBe(false);
  });

  it('sin shift:read enseña el cierre pero no enlaza al turno', async () => {
    canReadShifts.shiftRead = false;
    renderPage();

    expect(await screen.findByText('Cierre del 2026-12-12')).toBeTruthy();
    expect(screen.getByTestId('day-close-summary').textContent).toBe(
      '1 cierre recibido',
    );
    expect(screen.queryByRole('link', { name: /Ver el cierre/ })).toBeNull();
    expect(await screen.findByText(/Reserva nueva · Cancha 1/)).toBeTruthy();
  });

  it('actualiza también los cierres con el botón', async () => {
    renderPage();

    await screen.findByText('Cierre del 2026-12-12');
    const before = transport.requests.filter((request) =>
      request.url?.includes('/day-close-notices'),
    ).length;

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    await waitFor(() =>
      expect(
        transport.requests.filter((request) =>
          request.url?.includes('/day-close-notices'),
        ).length,
      ).toBeGreaterThan(before),
    );
  });

  it('restituye el aviso sin leer si falla la API y permite reintentar', async () => {
    const respondRead = (reply: { status: number; data?: unknown }) => {
      transport.setHandler((config) => {
        if (config.url?.endsWith('/day-close-notices')) {
          return { status: 200, data: { items: [] } };
        }
        if (config.url?.endsWith('/read')) return reply;
        if (config.url?.endsWith('/booking-notices')) {
          return { status: 200, data: [notice] };
        }
        return { status: 200, data: booking };
      });
    };
    respondRead({ status: 403, data: { code: 'FORBIDDEN' } });
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
    );

    // El error devuelve la marca: el aviso sigue sin leer y se ofrece reintento.
    const retry = await screen.findByRole('button', { name: 'Reintentar marcado' });
    expect(
      screen.getByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
    ).toBeTruthy();

    respondRead({
      status: 200,
      data: { noticeId: 'notice-1', readAt: '2026-12-13T10:05:00.000Z' },
    });
    fireEvent.click(retry);

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
      ).toBeNull(),
    );
    expect(screen.queryByRole('button', { name: 'Reintentar marcado' })).toBeNull();
  });

  it('revierte solo el aviso fallido y conserva lo que llegó en un refetch', async () => {
    let releaseRead: ((reply: { status: number; data?: unknown }) => void) | null =
      null;
    let list = [notice, cancelledNotice];
    transport.setHandler((config) => {
      if (config.url?.endsWith('/read')) {
        return new Promise((resolve) => {
          releaseRead = resolve;
        });
      }
      if (config.url?.endsWith('/day-close-notices')) {
        return { status: 200, data: { items: [] } };
      }
      if (config.url?.endsWith('/booking-notices')) {
        return { status: 200, data: list };
      }
      return { status: 200, data: booking };
    });
    const { client } = renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
    );
    await waitFor(() => expect(releaseRead).not.toBeNull());

    // Llega un aviso nuevo mientras la marca viaja: el rollback no puede
    // reemplazar la lista por la copia que había antes de abrir el aviso.
    list = [notice, cancelledNotice, otherCancelledNotice];
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: /Reserva cancelada/ }),
      ).toHaveLength(2),
    );

    releaseRead!({ status: 403, data: { code: 'FORBIDDEN' } });
    await screen.findByRole('button', { name: 'Reintentar marcado' });

    await waitFor(() =>
      expect(
        (client.getQueryData(['booking-notices', 'est-1']) as BookingNotice[])[0]
          .recipient.readAt,
      ).toBeNull(),
    );
    const cached = client.getQueryData([
      'booking-notices',
      'est-1',
    ]) as BookingNotice[];
    expect(cached).toHaveLength(3);
    expect(cached.map((item) => item.id)).toEqual([
      'notice-1',
      'notice-2',
      'notice-3',
    ]);
    expect(cached[1].recipient.readAt).toBe('2026-12-12T09:00:00.000Z');
  });

  it('ignora el fallo de una lectura anterior si un segundo intento ya confirmó el aviso', async () => {
    let rejectFirst: (() => void) | undefined;
    const confirmed = '2026-12-13T10:05:00.000Z';
    transport.setHandler((config) => {
      if (config.url?.endsWith('/read')) {
        if (rejectFirst) {
          return { status: 200, data: { noticeId: notice.id, readAt: confirmed } };
        }
        return new Promise((resolve) => {
          rejectFirst = () => resolve({ status: 403, data: { code: 'FORBIDDEN' } });
        });
      }
      if (config.url?.endsWith('/booking-notices')) return { status: 200, data: [notice] };
      if (config.url?.endsWith('/day-close-notices')) return { status: 200, data: { items: [] } };
      return { status: 200, data: booking };
    });
    const { client } = renderPage();
    const open = () => screen.findByRole('button', { name: /Aviso sin leer: Reserva nueva/ });
    const readAt = () =>
      client.getQueryData<BookingNotice[]>(['booking-notices', 'est-1'])?.[0].recipient.readAt;
    fireEvent.click(await open());
    await waitFor(() => expect(rejectFirst).toBeDefined());
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    fireEvent.click(await open());
    await waitFor(() => expect(readAt()).toBe(confirmed));
    rejectFirst!();
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(readAt()).toBe(confirmed);
    expect(screen.queryByRole('button', { name: 'Reintentar marcado' })).toBeNull();
  });

  it('acepta la primera confirmación si el segundo intento falló antes', async () => {
    let confirmFirst: (() => void) | undefined;
    const confirmed = '2026-12-13T10:05:00.000Z';
    transport.setHandler((config) => {
      if (config.url?.endsWith('/read')) {
        if (confirmFirst) {
          return { status: 403, data: { code: 'FORBIDDEN' } };
        }
        return new Promise((resolve) => {
          confirmFirst = () => resolve({ status: 200, data: { noticeId: notice.id, readAt: confirmed } });
        });
      }
      if (config.url?.endsWith('/booking-notices')) return { status: 200, data: [notice] };
      if (config.url?.endsWith('/day-close-notices')) return { status: 200, data: { items: [] } };
      return { status: 200, data: booking };
    });
    const { client } = renderPage();
    const open = () => screen.findByRole('button', { name: /Aviso sin leer: Reserva nueva/ });
    const readAt = () =>
      client.getQueryData<BookingNotice[]>(['booking-notices', 'est-1'])?.[0].recipient.readAt;
    fireEvent.click(await open());
    await waitFor(() => expect(confirmFirst).toBeDefined());
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    fireEvent.click(await open());
    await screen.findByRole('button', { name: 'Reintentar marcado' });
    expect(readAt()).toBeNull();
    confirmFirst!();
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(readAt()).toBe(confirmed);
    expect(screen.queryByRole('button', { name: 'Reintentar marcado' })).toBeNull();
  });

  it('no reescribe la lista en caché cuando la sesión cambió con la marca en vuelo', async () => {
    let releaseRead: ((reply: { status: number; data?: unknown }) => void) | null =
      null;
    let list = [notice, cancelledNotice];
    transport.setHandler((config) => {
      if (config.url === '/auth/login') {
        return {
          status: 200,
          data: { user: { id: 'user-1' }, accessToken: 'tok-1' },
        };
      }
      if (config.url === '/auth/logout') return { status: 204 };
      if (config.url?.endsWith('/read')) {
        return new Promise((resolve) => {
          releaseRead = resolve;
        });
      }
      if (config.url?.endsWith('/day-close-notices')) {
        return { status: 200, data: { items: [] } };
      }
      if (config.url?.endsWith('/booking-notices')) {
        return { status: 200, data: list };
      }
      return { status: 200, data: booking };
    });
    const { client } = renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
    );
    await waitFor(() => expect(releaseRead).not.toBeNull());

    list = [notice, cancelledNotice, otherCancelledNotice];
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: /Reserva cancelada/ }),
      ).toHaveLength(2),
    );
    const before = client.getQueryData(['booking-notices', 'est-1']);

    // Cerrar y volver a entrar con la misma cuenta: la marca en vuelo ya no
    // pertenece a la sesión vigente.
    await logout();
    await login('ana@test.com', 'secreta');
    releaseRead!({ status: 403, data: { code: 'FORBIDDEN' } });

    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(screen.queryByRole('button', { name: 'Reintentar marcado' })).toBeNull();

    // Ni rollback ni lista vieja: la caché de la sesión actual no se toca.
    expect(client.getQueryData(['booking-notices', 'est-1'])).toBe(before);
  });

  it('restituye el estado en la lista de la sede donde se abrió el aviso', async () => {
    let releaseRead: ((reply: { status: number; data?: unknown }) => void) | null =
      null;
    transport.setHandler((config) => {
      if (config.url?.includes('/establishments/est-2/')) {
        return config.url.endsWith('/day-close-notices')
          ? { status: 200, data: { items: [] } }
          : { status: 200, data: [] };
      }
      if (config.url?.endsWith('/read')) {
        return new Promise((resolve) => {
          releaseRead = resolve;
        });
      }
      if (config.url?.endsWith('/day-close-notices')) {
        return { status: 200, data: { items: [] } };
      }
      if (config.url?.endsWith('/booking-notices')) {
        return { status: 200, data: [notice] };
      }
      return { status: 200, data: booking };
    });
    const { client, rerenderPage } = renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
    );
    await waitFor(() => expect(releaseRead).not.toBeNull());

    // El dueño cambia de sede con la petición del leído en vuelo.
    venue.establishmentId = 'est-2';
    rerenderPage();
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
      ).toBeNull(),
    );

    releaseRead!({ status: 403, data: { code: 'FORBIDDEN' } });

    // La restitución cae en la lista de la sede original, no en la activa.
    await waitFor(() =>
      expect(
        (
          client.getQueryData(['booking-notices', 'est-1']) as BookingNotice[]
        )[0].recipient.readAt,
      ).toBeNull(),
    );

    venue.establishmentId = 'est-1';
    rerenderPage();
    expect(
      await screen.findByRole('button', { name: 'Reintentar marcado' }),
    ).toBeTruthy();
  });
});
