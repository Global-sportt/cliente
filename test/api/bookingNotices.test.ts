/** @vitest-environment node */
import {
  sampleData,
  notice,
  booking,
  makeHttp200Response,
  makeHttp200Response2,
  mockEstablishmentId,
  makeHttp200NoticeId,
  mockMarkBookingNoticeRead,
  makeHttp200Booking,
  mockApproveBookingNotice,
  makeCancelledStatus,
  makeInvalidStateError,
  makePermissionDeniedError,
  makeNetworkError,
  makeTimeoutError,
  makeHttp200User,
  makeHttp204Response,
  makeUnauthenticatedError,
  makeHttp200AccessToken,
  makeHttp200Response3,
  mockEmail,
  mockPassword,
  makeUnauthenticatedError2,
  makeCsrfTokenInvalidError,
  makeCancelledStatus2,
  makeHttp200CsrfToken,
  makeRunLateSessionSwitch,
  makeRunLateSessionSwitch2,
  makeHttp200User2,
  makeUnauthenticatedError3,
} from './mocks/bookingNotices.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  approveBookingNotice,
  denyBookingNotice,
  fetchBookingNotices,
  markBookingNoticeRead,
} from '../../src/api/bookingNotices';
import { login, logout, setSessionListener } from '../../src/api/client';
import { installTransport, runLateSessionSwitch } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

describe('bookingNotices API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', {
      cookie: 'reservas_csrf=csrf-1',
    });
    transport = installTransport(() => (makeHttp200Response()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('lista los avisos de la sede con el límite pedido', async () => {
    transport.setHandler(() => (makeHttp200Response2()));

    await expect(fetchBookingNotices(mockEstablishmentId, sampleData.fetchBookingNoticesValue)).resolves.toEqual([notice]);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/booking-notices');
    expect(request.method).toBe('get');
    expect(request.params).toEqual({ limit: 25 });
  });

  it('marca el aviso como leído del destinatario autenticado', async () => {
    transport.setHandler(() => (makeHttp200NoticeId()));

    await expect(markBookingNoticeRead(mockEstablishmentId, mockMarkBookingNoticeRead)).resolves.toEqual({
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
    transport.setHandler(() => (makeHttp200Booking()));

    await expect(approveBookingNotice(mockEstablishmentId, mockApproveBookingNotice)).resolves.toEqual(booking);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/bookings/bk-1/approve');
    expect(request.method).toBe('post');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-1');
    expect(request.data).toBe('{}');
  });

  it('deniega la reserva del aviso con CSRF', async () => {
    transport.setHandler(() => (makeCancelledStatus()));

    const result = await denyBookingNotice(mockEstablishmentId, mockApproveBookingNotice);

    expect(result.status).toBe('cancelled');
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/bookings/bk-1/deny');
    expect(request.method).toBe('post');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-1');
  });

  it('normaliza el 409 de una reserva que ya cambió de estado', async () => {
    transport.setHandler(() => (makeInvalidStateError()));

    await expect(approveBookingNotice(mockEstablishmentId, mockApproveBookingNotice)).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'INVALID_STATE',
    });
  });

  it('propaga un 403 con su código y no reintenta', async () => {
    transport.setHandler(() => (makePermissionDeniedError()));

    await expect(approveBookingNotice(mockEstablishmentId, mockApproveBookingNotice)).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      code: 'PERMISSION_DENIED',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('convierte un fallo de red en ApiError 0', async () => {
    transport.setHandler(() => (makeNetworkError()));

    await expect(approveBookingNotice(mockEstablishmentId, mockApproveBookingNotice)).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'NETWORK_ERROR',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('convierte un timeout en ApiError 0', async () => {
    transport.setHandler(() => (makeTimeoutError()));

    await expect(denyBookingNotice(mockEstablishmentId, mockApproveBookingNotice)).rejects.toMatchObject({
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
        return makeHttp200User();
      }
      if (config.url === '/auth/logout') return makeHttp204Response();
      if (config.url?.endsWith('/approve')) {
        approveCalls += 1;
        if (approveCalls === 1) {
          return makeUnauthenticatedError();
        }
        return makeHttp200Booking();
      }
      if (config.url === '/auth/refresh') {
        return makeHttp200AccessToken();
      }
      return makeHttp200Response3();
    });

    // La renovación legítima de la misma cuenta sí reenvía la aprobación.
    await login(mockEmail, mockPassword);
    try {
      await expect(approveBookingNotice(mockEstablishmentId, mockApproveBookingNotice)).resolves.toEqual(booking);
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
        return makeUnauthenticatedError();
      }
      if (config.url === '/auth/refresh') {
        return makeUnauthenticatedError2();
      }
      return makeHttp200Response3();
    });

    await expect(approveBookingNotice(mockEstablishmentId, mockApproveBookingNotice)).rejects.toMatchObject({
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
          return makeCsrfTokenInvalidError();
        }
        return makeCancelledStatus2();
      }
      if (config.url === '/auth/csrf') {
        return makeHttp200CsrfToken();
      }
      return makeHttp200Response3();
    });

    await expect(denyBookingNotice(mockEstablishmentId, mockApproveBookingNotice)).resolves.toMatchObject({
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
      () => markBookingNoticeRead(mockEstablishmentId, mockMarkBookingNoticeRead),
      makeRunLateSessionSwitch(),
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
      () => fetchBookingNotices(mockEstablishmentId),
      makeRunLateSessionSwitch2(),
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
          return makeHttp200User();
        case '/auth/logout':
          return makeHttp204Response();
        case '/auth/refresh':
          return makeHttp200User2();
        case '/establishments/est-1/booking-notices/notice-1/read':
          readCalls += 1;
          if (readCalls === 1) {
            return makeUnauthenticatedError3();
          }
          return makeHttp200NoticeId();
        default:
          throw new Error(`Solicitud inesperada: ${config.url}`);
      }
    });

    await login(mockEmail, mockPassword);
    try {
      await expect(markBookingNoticeRead(mockEstablishmentId, mockMarkBookingNoticeRead)).resolves.toEqual({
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
