/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  approveBookingNotice,
  denyBookingNotice,
  fetchBookingNotices,
  markBookingNoticeRead,
} from './bookingNotices';
import { login, logout, setSessionListener } from './client';
import { installTransport, runLateSessionSwitch } from './testTransport';

const notice = {
  id: 'notice-1',
  kind: 'created' as const,
  status: 'delivered' as const,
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
  paymentMethod: 'cash' as const,
  recipient: {
    role: 'staff' as const,
    status: 'delivered' as const,
    readAt: null,
  },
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
  status: 'confirmed' as const,
  paymentMethod: 'cash' as const,
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-04T19:00:00.000Z',
  updatedAt: '2026-12-04T19:05:00.000Z',
};

let transport: ReturnType<typeof installTransport>;

describe('bookingNotices API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', {
      cookie: 'reservas_csrf=csrf-1',
    });
    transport = installTransport(() => ({ status: 200, data: [] }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('lista los avisos de la sede con el límite pedido', async () => {
    transport.setHandler(() => ({ status: 200, data: [notice] }));

    await expect(fetchBookingNotices('est-1', 25)).resolves.toEqual([notice]);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/booking-notices');
    expect(request.method).toBe('get');
    expect(request.params).toEqual({ limit: 25 });
  });

  it('marca el aviso como leído del destinatario autenticado', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { noticeId: 'notice-1', readAt: '2026-12-13T10:00:00.000Z' },
    }));

    await expect(markBookingNoticeRead('est-1', 'notice-1')).resolves.toEqual({
      noticeId: 'notice-1',
      readAt: '2026-12-13T10:00:00.000Z',
    });

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe(
      '/establishments/est-1/booking-notices/notice-1/read',
    );
    expect(request.method).toBe('post');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-1');
  });

  it('aprueba la reserva del aviso con CSRF y sin cuerpo extra', async () => {
    transport.setHandler(() => ({ status: 200, data: booking }));

    await expect(approveBookingNotice('est-1', 'bk-1')).resolves.toEqual(booking);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/bookings/bk-1/approve');
    expect(request.method).toBe('post');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-1');
    expect(request.data).toBe('{}');
  });

  it('deniega la reserva del aviso con CSRF', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { ...booking, status: 'cancelled' },
    }));

    const result = await denyBookingNotice('est-1', 'bk-1');

    expect(result.status).toBe('cancelled');
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/bookings/bk-1/deny');
    expect(request.method).toBe('post');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-1');
  });

  it('normaliza el 409 de una reserva que ya cambió de estado', async () => {
    transport.setHandler(() => ({
      status: 409,
      data: {
        status: 409,
        code: 'INVALID_STATE',
        message: 'La reserva cambió de estado; recarga e intenta de nuevo.',
      },
    }));

    await expect(approveBookingNotice('est-1', 'bk-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'INVALID_STATE',
    });
  });

  it('propaga un 403 con su código y no reintenta', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: {
        status: 403,
        code: 'PERMISSION_DENIED',
        message: 'No puedes aprobar esta reserva.',
      },
    }));

    await expect(approveBookingNotice('est-1', 'bk-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      code: 'PERMISSION_DENIED',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('convierte un fallo de red en ApiError 0', async () => {
    transport.setHandler(() => ({ error: 'network' }));

    await expect(approveBookingNotice('est-1', 'bk-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'NETWORK_ERROR',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('convierte un timeout en ApiError 0', async () => {
    transport.setHandler(() => ({ error: 'timeout' }));

    await expect(denyBookingNotice('est-1', 'bk-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'TIMEOUT',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('renueva la sesión una vez y reintenta la aprobación', async () => {
    let approveCalls = 0;
    transport.setHandler((config) => {
      if (config.url === '/auth/login') {
        return {
          status: 200,
          data: { user: { id: 'user-1' }, accessToken: 'access-1' },
        };
      }
      if (config.url === '/auth/logout') return { status: 204 };
      if (config.url?.endsWith('/approve')) {
        approveCalls += 1;
        if (approveCalls === 1) {
          return {
            status: 401,
            data: {
              status: 401,
              code: 'UNAUTHENTICATED',
              message: 'Sesión vencida',
            },
          };
        }
        return { status: 200, data: booking };
      }
      if (config.url === '/auth/refresh') {
        return {
          status: 200,
          data: {
            accessToken: 'access-2',
            refreshToken: 'refresh-2',
            user: {
              id: 'user-1',
              email: 'ana@test.com',
              displayName: 'Ana',
              emailVerified: true,
            },
          },
        };
      }
      return { status: 200, data: {} };
    });

    // La renovación legítima de la misma cuenta sí reenvía la aprobación.
    await login('ana@test.com', 'secreta');
    try {
      await expect(approveBookingNotice('est-1', 'bk-1')).resolves.toEqual(booking);
      expect(approveCalls).toBe(2);
      expect(
        transport.requests.filter((request) => request.url === '/auth/refresh'),
      ).toHaveLength(1);
    } finally {
      await logout();
    }
  });

  it('una renovación fallida deja un solo intento y limpia la sesión', async () => {
    const sessions: Array<unknown> = [];
    const unsubscribe = setSessionListener((session) => sessions.push(session));

    transport.setHandler((config) => {
      if (config.url?.endsWith('/approve')) {
        return {
          status: 401,
          data: {
            status: 401,
            code: 'UNAUTHENTICATED',
            message: 'Sesión vencida',
          },
        };
      }
      if (config.url === '/auth/refresh') {
        return {
          status: 401,
          data: {
            status: 401,
            code: 'UNAUTHENTICATED',
            message: 'Refresh inválido',
          },
        };
      }
      return { status: 200, data: {} };
    });

    await expect(approveBookingNotice('est-1', 'bk-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
    });
    expect(
      transport.requests.filter((request) => request.url?.endsWith('/approve')),
    ).toHaveLength(1);
    expect(
      transport.requests.filter((request) => request.url === '/auth/refresh'),
    ).toHaveLength(1);
    expect(sessions).toContain(null);

    unsubscribe();
  });

  it('renueva el CSRF una vez y reintenta la denegación', async () => {
    let denyCalls = 0;
    transport.setHandler((config) => {
      if (config.url?.endsWith('/deny')) {
        denyCalls += 1;
        if (denyCalls === 1) {
          return {
            status: 403,
            data: {
              status: 403,
              code: 'CSRF_TOKEN_INVALID',
              message: 'CSRF inválido',
            },
          };
        }
        return { status: 200, data: { ...booking, status: 'cancelled' } };
      }
      if (config.url === '/auth/csrf') {
        return { status: 200, data: { csrfToken: 'csrf-2' } };
      }
      return { status: 200, data: {} };
    });

    await expect(denyBookingNotice('est-1', 'bk-1')).resolves.toMatchObject({
      status: 'cancelled',
    });
    expect(denyCalls).toBe(2);
    expect(
      transport.requests.filter((request) => request.url === '/auth/csrf'),
    ).toHaveLength(1);
  });

  it('no marca leído bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () => markBookingNoticeRead('est-1', 'notice-1'),
      { url: '/establishments/est-1/booking-notices/notice-1/read', method: 'post' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    // La marca no se reenvía: el leído pertenece a la sesión que lo abrió.
    expect(
      urls.filter(
        (url) => url === '/establishments/est-1/booking-notices/notice-1/read',
      ),
    ).toHaveLength(1);
  });

  it('no lista los avisos bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () => fetchBookingNotices('est-1'),
      { url: '/establishments/est-1/booking-notices', method: 'get' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/est-1/booking-notices'),
    ).toHaveLength(1);
  });

  it('renueva la sesión de la misma cuenta y reintenta el marcado de leído', async () => {
    let readCalls = 0;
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
        case '/establishments/est-1/booking-notices/notice-1/read':
          readCalls += 1;
          if (readCalls === 1) {
            return {
              status: 401,
              data: { code: 'UNAUTHENTICATED', message: 'Sesión vencida.' },
            };
          }
          return {
            status: 200,
            data: { noticeId: 'notice-1', readAt: '2026-12-13T10:00:00.000Z' },
          };
        default:
          throw new Error(`Solicitud inesperada: ${config.url}`);
      }
    });

    await login('ana@test.com', 'secreta');
    try {
      await expect(markBookingNoticeRead('est-1', 'notice-1')).resolves.toEqual({
        noticeId: 'notice-1',
        readAt: '2026-12-13T10:00:00.000Z',
      });
      expect(readCalls).toBe(2);
      expect(
        transport.requests.filter((request) => request.url === '/auth/refresh'),
      ).toHaveLength(1);
    } finally {
      await logout();
    }
  });
});
