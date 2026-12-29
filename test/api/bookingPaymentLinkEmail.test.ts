import {
  sampleData,
  makeHttp201BookingId,
  mockSendBookingPaymentLinkEmail,
  makePermissionDeniedError,
  makeNetworkError,
  makeTimeoutError,
  makeHttp200Response,
  makeUnauthenticatedError,
} from './mocks/bookingPaymentLinkEmail.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/client';
import { sendBookingPaymentLinkEmail } from '../../src/api/bookingPaymentLinkEmail';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

describe('bookingPaymentLinkEmail API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => (makeHttp201BookingId()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('POST pasa por el cliente real con CSRF y devuelve la respuesta', async () => {
    document.cookie = 'reservas_csrf=csrf-123';
    const result = await sendBookingPaymentLinkEmail(mockSendBookingPaymentLinkEmail, sampleData.b1Id);
    const request = transport.requests.at(-1)!;

    expect(request.url).toBe('/establishments/est-9/bookings/b1/payment-link-email');
    expect(request.method).toBe('post');
    expect(request.data).toBe('{}');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-123');
    expect(result.sentToEmail).toBe('jugador@test.com');
  });

  it('normaliza un 403 del servidor', async () => {
    transport.setHandler(() => (makePermissionDeniedError()));
    await expect(sendBookingPaymentLinkEmail(mockSendBookingPaymentLinkEmail, sampleData.b1Id)).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Sin permiso',
    });
  });

  it('normaliza red y timeout', async () => {
    transport.setHandler(() => (makeNetworkError()));
    await expect(sendBookingPaymentLinkEmail(mockSendBookingPaymentLinkEmail, sampleData.b1Id)).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    transport.setHandler(() => (makeTimeoutError()));
    await expect(sendBookingPaymentLinkEmail(mockSendBookingPaymentLinkEmail, sampleData.b1Id)).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    });
  });

  it('un 401 intenta refrescar una sola vez y expone la sesión caída', async () => {
    transport.setHandler((config) => {
      if (config.url === '/auth/csrf') return makeHttp200Response();
      return makeUnauthenticatedError();
    });

    await expect(sendBookingPaymentLinkEmail(mockSendBookingPaymentLinkEmail, sampleData.b1Id)).rejects.toBeInstanceOf(ApiError);
    expect(transport.requests.map((request) => request.url)).toEqual([
      '/establishments/est-9/bookings/b1/payment-link-email',
      '/auth/csrf',
      '/auth/refresh',
    ]);
  });
});
