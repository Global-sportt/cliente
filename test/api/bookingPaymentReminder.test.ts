import {
  sampleData,
  makeHttp201BookingId,
  mockSendBookingPaymentReminder,
  makeSendBookingPaymentReminder,
  makePermissionDeniedError,
  makeNetworkError,
  makeTimeoutError,
} from './mocks/bookingPaymentReminder.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendBookingPaymentReminder } from '../../src/api/bookingPaymentReminder';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

describe('bookingPaymentReminder API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => (makeHttp201BookingId()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('sin mensaje envía cuerpo vacío por el cliente real', async () => {
    document.cookie = 'reservas_csrf=tok-1';
    const result = await sendBookingPaymentReminder(mockSendBookingPaymentReminder, sampleData.b1Id);
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/bookings/b1/payment-reminder');
    expect(request.method).toBe('post');
    expect(request.data).toBe('{}');
    expect(request.headers.get('X-CSRF-Token')).toBe('tok-1');
    expect(result.bookingId).toBe('b1');
  });

  it('recorta el mensaje opcional antes de enviarlo', async () => {
    await sendBookingPaymentReminder(mockSendBookingPaymentReminder, sampleData.b1Id, makeSendBookingPaymentReminder());
    expect(transport.requests.at(-1)!.data).toBe('{"message":"Hola cobro"}');
  });

  it('normaliza 403, red y timeout', async () => {
    transport.setHandler(() => (makePermissionDeniedError()));
    await expect(sendBookingPaymentReminder(mockSendBookingPaymentReminder, sampleData.b1Id)).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
    });

    transport.setHandler(() => (makeNetworkError()));
    await expect(sendBookingPaymentReminder(mockSendBookingPaymentReminder, sampleData.b1Id)).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    transport.setHandler(() => (makeTimeoutError()));
    await expect(sendBookingPaymentReminder(mockSendBookingPaymentReminder, sampleData.b1Id)).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    });
  });
});
