import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

import { startMyCardPayment, startTenantCardPayment } from './cardPayments';

describe('cardPayments API', () => {
  beforeEach(() => {
    request.mockReset();
    request.mockResolvedValue({ paymentId: 'p1' });
  });

  it('POST card-payment del tenant con y sin cardOrigin', async () => {
    await startTenantCardPayment('est-1', 'bk-1');
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/bk-1/card-payment',
      { method: 'POST', data: {} },
    );

    await startTenantCardPayment('est-1', 'bk-2', { cardOrigin: 'international' });
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/bk-2/card-payment',
      { method: 'POST', data: { cardOrigin: 'international' } },
    );
  });

  it('POST card-payment del jugador (/me)', async () => {
    await startMyCardPayment('bk-3', { cardOrigin: 'national' });
    expect(request).toHaveBeenCalledWith('/me/bookings/bk-3/card-payment', {
      method: 'POST',
      data: { cardOrigin: 'national' },
    });
  });
});