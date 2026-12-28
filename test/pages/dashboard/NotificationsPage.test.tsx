/** @vitest-environment jsdom */
import {
  notice,
  cancelledNotice,
  otherCancelledNotice,
  makeCases,
  mockEstablishmentId,
  makePendingPaymentBookings,
  makeHttp200Items,
  makeHttp200NoticeId,
  makeHttp200Response,
  makeHttp200Booking,
  makeHttp200Response2,
  makeCancelledBookings,
  makeDeliveredCancelled,
  makeHttp200Response3,
  makeHttp200Items2,
  makeBadRequestError,
  mockEstablishmentId2,
  makeBadRequestError2,
  makeForbiddenError,
  makeGetQueryData,
  makeGetQueryData2,
  mockConfirmed,
  makeHttp200User,
  makeHttp204Response,
  mockEmail,
  mockPassword,
} from './mocks/NotificationsPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookingNotice } from '../../../src/api/bookingNotices';
import { login, logout } from '../../../src/api/client';
import { installTransport } from '../../api/mocks/testTransport.mock';
import { ToastProvider } from '../../../src/components/ToastProvider';
import { NotificationsPage } from '../../../src/pages/dashboard/NotificationsPage';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const venue = vi.hoisted(() => ({
  establishmentId: 'est-1' as string | null,
  pendingEstablishments: false,
  timeZone: 'America/Bogota' as string | null,
  bookings: [] as Array<{ id: string; status: string }>,
}));

const refetchBookings = vi.hoisted(() => vi.fn(() => Promise.resolve()));

const canReadShifts = vi.hoisted(() => ({ shiftRead: true, dayClose: true }));

vi.mock('../../../src/dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    venues: [],
    establishmentId: venue.establishmentId,
  }),
}));

vi.mock('../../../src/dashboard/useVenueData', () => ({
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

vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'shift:read'
        ? canReadShifts.shiftRead
        : code === 'day:close'
          ? canReadShifts.dayClose
          : true,
  }),
}));

vi.mock('../../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: initialStateData.userId } }),
}));

afterEach(cleanup);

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
        <MemoryRouter initialEntries={makeCases()}>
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
    venue.establishmentId = mockEstablishmentId;
    venue.pendingEstablishments = false;
    venue.timeZone = 'America/Bogota';
    venue.bookings = makePendingPaymentBookings();
    canReadShifts.shiftRead = true;
    canReadShifts.dayClose = true;
    refetchBookings.mockClear();
    window.localStorage.clear();
    vi.stubEnv('VITE_PAYMENT_FLOW_MOCK', '0');
    document.cookie = 'reservas_csrf=csrf-1';
    transport = installTransport((config) => {
      if (config.url?.endsWith('/day-close-notices')) {
        return makeHttp200Items();
      }
      if (config.url?.endsWith('/read')) {
        return makeHttp200NoticeId();
      }
      if (config.url?.endsWith('/booking-notices')) {
        return makeHttp200Response();
      }
      return makeHttp200Booking();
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
        return makeHttp200Response2();
      }
      if (config.url?.endsWith('/read')) {
        return makeHttp200NoticeId();
      }
      return makeHttp200Booking();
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
    venue.bookings = makeCancelledBookings();
    renderPage();

    expect(await screen.findByText(/Reserva nueva · Cancha 1/)).toBeTruthy();
  });

  it('distingue el aviso de cancelación del de alta', async () => {
    const cancelled: BookingNotice = makeDeliveredCancelled();
    transport.setHandler((config) =>
      config.url?.endsWith('/booking-notices')
        ? { status: 200, data: [notice, cancelled] }
        : makeHttp200Booking(),
    );
    renderPage();

    expect(await screen.findByText(/Reserva cancelada · Cancha 1/)).toBeTruthy();
    expect(screen.getByText(/Reserva nueva · Cancha 1/)).toBeTruthy();
  });

  it('muestra el estado vacío cuando no hay avisos', async () => {
    transport.setHandler(() => (makeHttp200Response3()));
    renderPage();

    expect(
      await screen.findByText(/No hay avisos de reservas para esta sede/),
    ).toBeTruthy();
  });

  it('muestra el error de la API y permite reintentar', async () => {
    transport.setHandler((config) =>
      config.url?.endsWith('/day-close-notices')
        ? makeHttp200Items2()
        : makeBadRequestError(),
    );
    renderPage();

    expect(await screen.findByText('No disponible')).toBeTruthy();

    transport.setHandler((config) =>
      config.url?.endsWith('/day-close-notices')
        ? makeHttp200Items2()
        : makeHttp200Response(),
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

    venue.establishmentId = mockEstablishmentId2;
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
        return makeBadRequestError2();
      }
      if (config.url?.endsWith('/booking-notices')) {
        return makeHttp200Response();
      }
      return makeHttp200Booking();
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
          return makeHttp200Items2();
        }
        if (config.url?.endsWith('/read')) return reply;
        if (config.url?.endsWith('/booking-notices')) {
          return makeHttp200Response();
        }
        return makeHttp200Booking();
      });
    };
    respondRead(makeForbiddenError());
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
    );

    // El error devuelve la marca: el aviso sigue sin leer y se ofrece reintento.
    const retry = await screen.findByRole('button', { name: 'Reintentar marcado' });
    expect(
      screen.getByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
    ).toBeTruthy();

    respondRead(makeHttp200NoticeId());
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
        return makeHttp200Items2();
      }
      if (config.url?.endsWith('/booking-notices')) {
        return { status: 200, data: list };
      }
      return makeHttp200Booking();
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

    releaseRead!(makeForbiddenError());
    await screen.findByRole('button', { name: 'Reintentar marcado' });

    await waitFor(() =>
      expect(
        (client.getQueryData(makeGetQueryData()) as BookingNotice[])[0]
          .recipient.readAt,
      ).toBeNull(),
    );
    const cached = client.getQueryData(makeGetQueryData2()) as BookingNotice[];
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
    const confirmed = mockConfirmed;
    transport.setHandler((config) => {
      if (config.url?.endsWith('/read')) {
        if (rejectFirst) {
          return { status: 200, data: { noticeId: notice.id, readAt: confirmed } };
        }
        return new Promise((resolve) => {
          rejectFirst = () => resolve(makeForbiddenError());
        });
      }
      if (config.url?.endsWith('/booking-notices')) return makeHttp200Response();
      if (config.url?.endsWith('/day-close-notices')) return makeHttp200Items2();
      return makeHttp200Booking();
    });
    const { client } = renderPage();
    const open = () => screen.findByRole('button', { name: /Aviso sin leer: Reserva nueva/ });
    const readAt = () =>
      client.getQueryData<BookingNotice[]>(makeGetQueryData())?.[0].recipient.readAt;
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
    const confirmed = mockConfirmed;
    transport.setHandler((config) => {
      if (config.url?.endsWith('/read')) {
        if (confirmFirst) {
          return makeForbiddenError();
        }
        return new Promise((resolve) => {
          confirmFirst = () => resolve({ status: 200, data: { noticeId: notice.id, readAt: confirmed } });
        });
      }
      if (config.url?.endsWith('/booking-notices')) return makeHttp200Response();
      if (config.url?.endsWith('/day-close-notices')) return makeHttp200Items2();
      return makeHttp200Booking();
    });
    const { client } = renderPage();
    const open = () => screen.findByRole('button', { name: /Aviso sin leer: Reserva nueva/ });
    const readAt = () =>
      client.getQueryData<BookingNotice[]>(makeGetQueryData())?.[0].recipient.readAt;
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
        return makeHttp200User();
      }
      if (config.url === '/auth/logout') return makeHttp204Response();
      if (config.url?.endsWith('/read')) {
        return new Promise((resolve) => {
          releaseRead = resolve;
        });
      }
      if (config.url?.endsWith('/day-close-notices')) {
        return makeHttp200Items2();
      }
      if (config.url?.endsWith('/booking-notices')) {
        return { status: 200, data: list };
      }
      return makeHttp200Booking();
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
    const before = client.getQueryData(makeGetQueryData());

    // Cerrar y volver a entrar con la misma cuenta: la marca en vuelo ya no
    // pertenece a la sesión vigente.
    await logout();
    await login(mockEmail, mockPassword);
    releaseRead!(makeForbiddenError());

    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(screen.queryByRole('button', { name: 'Reintentar marcado' })).toBeNull();

    // Ni rollback ni lista vieja: la caché de la sesión actual no se toca.
    expect(client.getQueryData(makeGetQueryData())).toBe(before);
  });

  it('restituye el estado en la lista de la sede donde se abrió el aviso', async () => {
    let releaseRead: ((reply: { status: number; data?: unknown }) => void) | null =
      null;
    transport.setHandler((config) => {
      if (config.url?.includes('/establishments/est-2/')) {
        return config.url.endsWith('/day-close-notices')
          ? makeHttp200Items2()
          : makeHttp200Response3();
      }
      if (config.url?.endsWith('/read')) {
        return new Promise((resolve) => {
          releaseRead = resolve;
        });
      }
      if (config.url?.endsWith('/day-close-notices')) {
        return makeHttp200Items2();
      }
      if (config.url?.endsWith('/booking-notices')) {
        return makeHttp200Response();
      }
      return makeHttp200Booking();
    });
    const { client, rerenderPage } = renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
    );
    await waitFor(() => expect(releaseRead).not.toBeNull());

    // El dueño cambia de sede con la petición del leído en vuelo.
    venue.establishmentId = mockEstablishmentId2;
    rerenderPage();
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /Aviso sin leer: Reserva nueva/ }),
      ).toBeNull(),
    );

    releaseRead!(makeForbiddenError());

    // La restitución cae en la lista de la sede original, no en la activa.
    await waitFor(() =>
      expect(
        (
          client.getQueryData(makeGetQueryData()) as BookingNotice[]
        )[0].recipient.readAt,
      ).toBeNull(),
    );

    venue.establishmentId = mockEstablishmentId;
    rerenderPage();
    expect(
      await screen.findByRole('button', { name: 'Reintentar marcado' }),
    ).toBeTruthy();
  });
});
