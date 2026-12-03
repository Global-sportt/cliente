import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../api/bookings';
import { isBookingPaid, waitForBookingConfirmation } from './bookingPaymentPoll';

function booking(status: Booking['status']): Booking {
  return {
    id: 'b1',
    publicCode: 'BK',
    establishmentId: 'e1',
    spaceId: 's1',
    playerId: 'p1',
    createdByUserId: 'p1',
    startsAt: '',
    endsAt: '',
    status,
    paymentMethod: 'card',
    totalMinor: '1',
    currency: 'COP',
    expiresAt: null,
    createdAt: '',
    updatedAt: '',
  };
}

describe('bookingPaymentPoll', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('isBookingPaid reconoce estados liquidados', () => {
    expect(isBookingPaid(booking('confirmed'))).toBe(true);
    expect(isBookingPaid(booking('pending_payment'))).toBe(false);
  });

  it('waitForBookingConfirmation repite hasta salir de pending_payment', async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce(booking('pending_payment'))
      .mockResolvedValueOnce(booking('confirmed'));

    const promise = waitForBookingConfirmation(load, { timeoutMs: 5_000 });
    await vi.advanceTimersByTimeAsync(700);
    const result = await promise;

    expect(result.status).toBe('confirmed');
    expect(load).toHaveBeenCalledTimes(2);
  });
});