import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startMyCardPayment, startTenantCardPayment } from './cardPayments';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

describe('cardPayments API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => ({
      status: 201,
      data: { paymentId: 'p1', status: 'pending' },
    }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('POST card-payment del tenant con y sin cardOrigin', async () => {
    document.cookie = 'reservas_csrf=csrf-card';
    await startTenantCardPayment('est-1', 'bk-1');
    let request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/bookings/bk-1/card-payment');
    expect(request.method).toBe('post');
    expect(request.data).toBe('{}');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-card');

    await startTenantCardPayment('est-1', 'bk-2', { cardOrigin: 'international' });
    request = transport.requests.at(-1)!;
    expect(request.data).toBe('{"cardOrigin":"international"}');
  });

  it('POST card-payment del jugador (/me)', async () => {
    await startMyCardPayment('bk-3', { cardOrigin: 'national' });
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/me/bookings/bk-3/card-payment');
    expect(request.data).toBe('{"cardOrigin":"national"}');
  });

  it('un 403 no reintenta el pago', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: { status: 403, code: 'PERMISSION_DENIED', message: 'sin permiso' },
    }));
    await expect(startMyCardPayment('bk-3')).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('normaliza red y timeout', async () => {
    transport.setHandler(() => ({ error: 'network' }));
    await expect(startMyCardPayment('bk-3')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    transport.setHandler(() => ({ error: 'timeout' }));
    await expect(startMyCardPayment('bk-3')).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    });
  });
});
