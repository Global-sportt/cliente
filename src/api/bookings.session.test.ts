/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchMyBookings } from './bookings';
import { login, logout } from './client';
import {
  installTransport,
  runLateSessionSwitch,
  runLateSuccessSessionSwitch,
} from './testTransport';

/**
 * `GET /me/bookings` es una lectura autenticada: la lista pertenece a la
 * cuenta que la pidió. Se prueba con el cliente real (sesión, refresh y
 * normalización), no con el contrato mockeado de `bookings.test.ts`.
 */
const page = {
  items: [
    {
      id: 'bk-1',
      publicCode: 'BK-1',
      establishmentId: 'est-1',
      spaceId: 'space-1',
      playerId: 'player-1',
      createdByUserId: 'user-1',
      startsAt: '2026-12-05T15:00:00.000Z',
      endsAt: '2026-12-05T16:00:00.000Z',
      status: 'confirmed',
      paymentMethod: 'cash',
      totalMinor: '4500000',
      currency: 'COP',
      expiresAt: null,
      createdAt: '2026-12-04T19:00:00.000Z',
      updatedAt: '2026-12-04T19:05:00.000Z',
    },
  ],
  nextCursor: null,
  hasMore: false,
};

let transport: ReturnType<typeof installTransport>;

describe('reservas propias: sesión que las pidió', () => {
  beforeEach(() => {
    vi.stubGlobal('document', {
      cookie: 'reservas_csrf=csrf-1',
    });
    transport = installTransport(() => ({ status: 200, data: page }));
  });

  afterEach(async () => {
    await logout();
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('no entrega la lista bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () => fetchMyBookings(),
      { url: '/me/bookings', method: 'get' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    // La lectura no se reenvía: la respuesta era de la cuenta anterior.
    expect(urls.filter((url) => url === '/me/bookings')).toHaveLength(1);
  });

  it('renueva la sesión de la misma cuenta y reintenta la lectura', async () => {
    let listCalls = 0;
    transport.setHandler((config) => {
      switch (config.url) {
        case '/auth/login':
          return {
            status: 200,
            data: { user: { id: 'user-1' }, accessToken: 'access-1' },
          };
        case '/auth/logout':
          return { status: 204 };
        case '/auth/refresh':
          return {
            status: 200,
            data: { user: { id: 'user-1' }, accessToken: 'access-2' },
          };
        case '/me/bookings':
          listCalls += 1;
          if (listCalls === 1) {
            return {
              status: 401,
              data: { code: 'UNAUTHENTICATED', message: 'Sesión vencida.' },
            };
          }
          return { status: 200, data: page };
        default:
          throw new Error(`Solicitud inesperada: ${config.url}`);
      }
    });

    await login('ana@test.com', 'secreta');

    const result = await fetchMyBookings({ status: 'confirmed', limit: 5 });

    expect(result.items.map((item) => item.id)).toEqual(['bk-1']);
    expect(result.hasMore).toBe(false);
    expect(listCalls).toBe(2);
    expect(
      transport.requests.filter((request) => request.url === '/auth/refresh'),
    ).toHaveLength(1);
    // El reintento viaja con el token renovado de la misma cuenta.
    expect(transport.requests.at(-1)?.headers.get('Authorization')).toBe(
      'Bearer access-2',
    );
  });

  it('descarta una respuesta 200 que llega después de entrar con otra cuenta', async () => {
    const { result, error, urls } = await runLateSuccessSessionSwitch(
      transport,
      () => fetchMyBookings(),
      { url: '/me/bookings', data: page },
    );

    // La lista es de la cuenta anterior: no se entrega a la nueva sesión...
    expect(result).toBeNull();
    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    // ...ni se vuelve a pedir: una sola petición, la de A.
    expect(urls.filter((url) => url === '/me/bookings')).toHaveLength(1);
  });

  it('entrega la misma lectura cuando la sesión no cambió', async () => {
    const { result, error, urls } = await runLateSuccessSessionSwitch(
      transport,
      () => fetchMyBookings(),
      { url: '/me/bookings', data: page },
      { switchSession: false },
    );

    // Control: sin cambio de sesión la respuesta es válida y viaja una vez.
    expect(error).toBeNull();
    expect((result as { items: Array<{ id: string }> }).items.map((item) => item.id)).toEqual([
      'bk-1',
    ]);
    expect(urls.filter((url) => url === '/me/bookings')).toHaveLength(1);
  });
});
