import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

import { sendBookingPaymentLinkEmail } from './bookingPaymentLinkEmail';

describe('bookingPaymentLinkEmail API', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('POST payment-link-email sin cuerpo', async () => {
    request.mockResolvedValue({ bookingId: 'b1' });
    await sendBookingPaymentLinkEmail('est-9', 'b1');
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-9/bookings/b1/payment-link-email',
      expect.objectContaining({ method: 'POST', data: {} }),
    );
  });
});