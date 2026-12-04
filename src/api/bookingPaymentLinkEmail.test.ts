import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import { sendBookingPaymentLinkEmail } from './bookingPaymentLinkEmail';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

describe('bookingPaymentLinkEmail API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => ({
      status: 201,
      data: {
        bookingId: 'b1',
        publicCode: 'BK-1',
        sentAt: '2026-12-01T12:00:00.000Z',
        nextAllowedAt: '2026-12-01T16:00:00.000Z',
        sentToEmail: 'jugador@test.com',
      },
    }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('POST pasa por el cliente real con CSRF y devuelve la respuesta', async () => {
    document.cookie = 'reservas_csrf=csrf-123';
    const result = await sendBookingPaymentLinkEmail('est-9', 'b1');
    const request = transport.requests.at(-1)!;

    expect(request.url).toBe('/establishments/est-9/bookings/b1/payment-link-email');
    expect(request.method).toBe('post');
    expect(request.data).toBe('{}');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-123');
    expect(result.sentToEmail).toBe('jugador@test.com');
  });

  it('normaliza un 403 del servidor', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: { status: 403, code: 'PERMISSION_DENIED', message: 'Sin permiso' },
    }));
    await expect(sendBookingPaymentLinkEmail('est-9', 'b1')).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Sin permiso',
    });
  });

  it('normaliza red y timeout', async () => {
    transport.setHandler(() => ({ error: 'network' }));
    await expect(sendBookingPaymentLinkEmail('est-9', 'b1')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    transport.setHandler(() => ({ error: 'timeout' }));
    await expect(sendBookingPaymentLinkEmail('est-9', 'b1')).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    });
  });

  it('un 401 intenta refrescar una sola vez y expone la sesión caída', async () => {
    transport.setHandler((config) => {
      if (config.url === '/auth/csrf') return { status: 200, data: {} };
      return {
        status: 401,
        data: { status: 401, code: 'UNAUTHENTICATED', message: 'no' },
      };
    });

    await expect(sendBookingPaymentLinkEmail('est-9', 'b1')).rejects.toBeInstanceOf(ApiError);
    expect(transport.requests.map((request) => request.url)).toEqual([
      '/establishments/est-9/bookings/b1/payment-link-email',
      '/auth/csrf',
      '/auth/refresh',
    ]);
  });
});
