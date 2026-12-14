/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logout } from './client';
import {
  installTransport,
  runLateSessionSwitch,
  runLateSuccessSessionSwitch,
} from './testTransport';
import { createTenantBooking } from './venue';

/**
 * Alta de reserva con el cliente real (Axios, sesión, CSRF y normalización de
 * errores), no con `../../api/venue` mockeado como en `ReservationsPage`.
 *
 * Un 401 tardío cuyo `refresh` ya pertenece a otra cuenta no puede entregar la
 * reserva ni reenviar el POST bajo la cuenta nueva: la respuesta era de la
 * sesión anterior.
 */
describe('createTenantBooking: sesión que inicia el alta', () => {
  let transport: ReturnType<typeof installTransport>;

  beforeEach(() => {
    vi.stubGlobal('document', {
      cookie: 'reservas_csrf=csrf-test',
    });
    transport = installTransport(() => ({
      status: 200,
      data: { id: 'bk-1', status: 'pending_payment' },
    }));
  });

  afterEach(async () => {
    await logout();
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('descarta el alta cuando el 401 llega tras cambiar de cuenta', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () =>
        createTenantBooking(
          'est-1',
          {
            spaceId: 's1',
            playerId: 'p1',
            paymentMethod: 'cash',
            startsAt: '2026-12-20T15:00:00.000Z',
            endsAt: '2026-12-20T16:00:00.000Z',
          },
          'idem-late',
        ),
      { url: '/establishments/est-1/bookings', method: 'post' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    // El alta no se reenvía: una sola petición, la de la cuenta anterior.
    expect(
      urls.filter((url) => url === '/establishments/est-1/bookings'),
    ).toHaveLength(1);
    expect(
      transport.requests.filter(
        (request) =>
          (request.method ?? '').toLowerCase() === 'post' &&
          request.url === '/establishments/est-1/bookings',
      ),
    ).toHaveLength(1);
  });

  it('descarta el alta si el 200 llega después de entrar con otra cuenta', async () => {
    const { result, error, urls } = await runLateSuccessSessionSwitch(
      transport,
      () => createBooking(),
      { url: '/establishments/est-1/bookings', method: 'post', data: created },
    );

    // El alta quedó en la API de la cuenta anterior: esta sesión no recibe la
    // reserva ni la vuelve a crear.
    expect(result).toBeNull();
    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/est-1/bookings'),
    ).toHaveLength(1);
  });

  it('entrega el alta cuando la sesión no cambió', async () => {
    const { result, error, urls } = await runLateSuccessSessionSwitch(
      transport,
      () => createBooking(),
      { url: '/establishments/est-1/bookings', method: 'post', data: created },
      { switchSession: false },
    );

    // Control: sin cambio de sesión la reserva es de esta cuenta y viaja una vez.
    expect(error).toBeNull();
    expect((result as { id: string }).id).toBe('bk-1');
    expect(
      urls.filter((url) => url === '/establishments/est-1/bookings'),
    ).toHaveLength(1);
  });
});

const created = { id: 'bk-1', status: 'pending_payment' };

function createBooking() {
  return createTenantBooking(
    'est-1',
    {
      spaceId: 's1',
      playerId: 'p1',
      paymentMethod: 'cash',
      startsAt: '2026-12-20T15:00:00.000Z',
      endsAt: '2026-12-20T16:00:00.000Z',
    },
    'idem-late-200',
  );
}
