import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendBookingPaymentReminder } from './bookingPaymentReminder';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

describe('bookingPaymentReminder API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => ({
      status: 201,
      data: {
        bookingId: 'b1',
        publicCode: 'BK-1',
        sentAt: '2026-12-01T12:00:00.000Z',
        nextAllowedAt: '2026-12-01T16:00:00.000Z',
      },
    }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('sin mensaje envía cuerpo vacío por el cliente real', async () => {
    document.cookie = 'reservas_csrf=tok-1';
    const result = await sendBookingPaymentReminder('est-1', 'b1');
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/bookings/b1/payment-reminder');
    expect(request.method).toBe('post');
    expect(request.data).toBe('{}');
    expect(request.headers.get('X-CSRF-Token')).toBe('tok-1');
    expect(result.bookingId).toBe('b1');
  });

  it('recorta el mensaje opcional antes de enviarlo', async () => {
    await sendBookingPaymentReminder('est-1', 'b1', { message: '  Hola cobro  ' });
    expect(transport.requests.at(-1)!.data).toBe('{"message":"Hola cobro"}');
  });

  it('normaliza 403, red y timeout', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: { status: 403, code: 'PERMISSION_DENIED', message: 'Sin permiso' },
    }));
    await expect(sendBookingPaymentReminder('est-1', 'b1')).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
    });

    transport.setHandler(() => ({ error: 'network' }));
    await expect(sendBookingPaymentReminder('est-1', 'b1')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    transport.setHandler(() => ({ error: 'timeout' }));
    await expect(sendBookingPaymentReminder('est-1', 'b1')).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    });
  });
});
