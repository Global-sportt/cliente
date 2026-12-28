import {
  makePendingStatus,
  mockEstablishmentId,
  mockBookingId,
  mockBookingId2,
  makeStartTenantCardPayment,
  mockBookingId3,
  makeStartMyCardPayment,
  makePermissionDeniedError,
  makeNetworkError,
  makeTimeoutError,
} from './mocks/cardPayments.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startMyCardPayment, startTenantCardPayment } from '../../src/api/cardPayments';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

describe('cardPayments API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => (makePendingStatus()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('POST card-payment del tenant con y sin cardOrigin', async () => {
    document.cookie = 'reservas_csrf=csrf-card';
    await startTenantCardPayment(mockEstablishmentId, mockBookingId);
    let request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/bookings/bk-1/card-payment');
    expect(request.method).toBe('post');
    expect(request.data).toBe('{}');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-card');

    await startTenantCardPayment(mockEstablishmentId, mockBookingId2, makeStartTenantCardPayment());
    request = transport.requests.at(-1)!;
    expect(request.data).toBe('{"cardOrigin":"international"}');
  });

  it('POST card-payment del jugador (/me)', async () => {
    await startMyCardPayment(mockBookingId3, makeStartMyCardPayment());
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/me/bookings/bk-3/card-payment');
    expect(request.data).toBe('{"cardOrigin":"national"}');
  });

  it('un 403 no reintenta el pago', async () => {
    transport.setHandler(() => (makePermissionDeniedError()));
    await expect(startMyCardPayment(mockBookingId3)).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('normaliza red y timeout', async () => {
    transport.setHandler(() => (makeNetworkError()));
    await expect(startMyCardPayment(mockBookingId3)).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    transport.setHandler(() => (makeTimeoutError()));
    await expect(startMyCardPayment(mockBookingId3)).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    });
  });
});
