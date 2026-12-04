import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../api/bookings';
import { isBookingPaid, isCardPaymentSettled, waitForBookingConfirmation } from './bookingPaymentPoll';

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

  it('isCardPaymentSettled exige tarjeta', () => {
    expect(isCardPaymentSettled(booking('confirmed'))).toBe(true);
    expect(isCardPaymentSettled({ ...booking('confirmed'), paymentMethod: 'cash' })).toBe(false);
  });

  it('waitForBookingConfirmation agota el tiempo y devuelve el último estado', async () => {
    const load = vi.fn().mockResolvedValue(booking('pending_payment'));
    const promise = waitForBookingConfirmation(load, { timeoutMs: 5_000 });
    await vi.runAllTimersAsync();
    const result = await promise;
    expect(result.status).toBe('pending_payment');
    expect(load.mock.calls.length).toBeGreaterThan(0);
  });

  it('waitForBookingConfirmation repite hasta salir de pending_payment', async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce(booking('pending_payment'))
      .mockResolvedValueOnce({ ...booking('pending_payment'), publicCode: 'segunda' })
      .mockResolvedValueOnce(booking('confirmed'));

    let settled = false;
    const promise = waitForBookingConfirmation(load, { timeoutMs: 5_000 }).then((value) => {
      settled = true;
      return value;
    });

    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(600);
    expect(load).toHaveBeenCalledTimes(2);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1_200);
    const result = await promise;

    expect(result.status).toBe('confirmed');
    expect(load).toHaveBeenCalledTimes(3);
  });
});