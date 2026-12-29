/** @vitest-environment node */
import {
  makeHttp200Page,
  makeRunLateSessionSwitch,
  makeHttp200User,
  makeHttp204Response,
  makeHttp200User2,
  makeUnauthenticatedError,
  mockEmail,
  mockPassword,
  makeConfirmedFetchMyBookings,
  makeRunLateSuccessSessionSwitch,
  makeRunLateSuccessSessionSwitch2,
} from './mocks/bookings.session.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchMyBookings } from '../../src/api/bookings';
import { login, logout } from '../../src/api/client';
import {
  installTransport,
  runLateSessionSwitch,
  runLateSuccessSessionSwitch,
} from './mocks/testTransport.mock';

/**
 * `GET /me/bookings` es una lectura autenticada: la lista pertenece a la
 * cuenta que la pidió. Se prueba con el cliente real (sesión, refresh y
 * normalización), no con el contrato mockeado de `bookings.test.ts`.
 */

let transport: ReturnType<typeof installTransport>;

describe('reservas propias: sesión que las pidió', () => {
  beforeEach(() => {
    vi.stubGlobal('document', {
      cookie: 'reservas_csrf=csrf-1',
    });
    transport = installTransport(() => (makeHttp200Page()));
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
      makeRunLateSessionSwitch(),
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
          return makeHttp200User();
        case '/auth/logout':
          return makeHttp204Response();
        case '/auth/refresh':
          return makeHttp200User2();
        case '/me/bookings':
          listCalls += 1;
          if (listCalls === 1) {
            return makeUnauthenticatedError();
          }
          return makeHttp200Page();
        default:
          throw new Error(`Solicitud inesperada: ${config.url}`);
      }
    });

    await login(mockEmail, mockPassword);

    const result = await fetchMyBookings(makeConfirmedFetchMyBookings());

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
      makeRunLateSuccessSessionSwitch(),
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
      makeRunLateSuccessSessionSwitch(),
      makeRunLateSuccessSessionSwitch2(),
    );

    // Control: sin cambio de sesión la respuesta es válida y viaja una vez.
    expect(error).toBeNull();
    expect((result as { items: Array<{ id: string }> }).items.map((item) => item.id)).toEqual([
      'bk-1',
    ]);
    expect(urls.filter((url) => url === '/me/bookings')).toHaveLength(1);
  });
});
