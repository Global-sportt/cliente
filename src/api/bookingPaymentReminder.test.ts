import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

import { sendBookingPaymentReminder } from './bookingPaymentReminder';

describe('bookingPaymentReminder API', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('POST payment-reminder sin mensaje envía cuerpo vacío', async () => {
    request.mockResolvedValue({ bookingId: 'b1' });
    await sendBookingPaymentReminder('est-1', 'b1');
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/b1/payment-reminder',
      expect.objectContaining({ method: 'POST', data: {} }),
    );
  });

  it('POST payment-reminder recorta el mensaje opcional', async () => {
    request.mockResolvedValue({ bookingId: 'b1' });
    await sendBookingPaymentReminder('est-1', 'b1', { message: '  Hola cobro  ' });
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/b1/payment-reminder',
      expect.objectContaining({ data: { message: 'Hola cobro' } }),
    );
  });
});