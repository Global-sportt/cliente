import {
  booking,
  mockBooking,
  mockBooking2,
  makeIsCardPaymentSettled,
  makeWaitForBookingConfirmation,
  makeMockResolvedValueOnceResponse,
} from './mocks/bookingPaymentPoll.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isBookingPaid, isCardPaymentSettled, waitForBookingConfirmation } from '../../src/lib/bookingPaymentPoll';

describe('bookingPaymentPoll', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('isBookingPaid reconoce estados liquidados', () => {
    expect(isBookingPaid(booking(mockBooking))).toBe(true);
    expect(isBookingPaid(booking(mockBooking2))).toBe(false);
  });

  it('isCardPaymentSettled exige tarjeta', () => {
    expect(isCardPaymentSettled(booking(mockBooking))).toBe(true);
    expect(isCardPaymentSettled(makeIsCardPaymentSettled())).toBe(false);
  });

  it('waitForBookingConfirmation agota el tiempo y devuelve el último estado', async () => {
    const load = vi.fn().mockResolvedValue(booking(mockBooking2));
    const promise = waitForBookingConfirmation(load, makeWaitForBookingConfirmation());
    await vi.runAllTimersAsync();
    const result = await promise;
    expect(result.status).toBe('pending_payment');
    expect(load.mock.calls.length).toBeGreaterThan(0);
  });

  it('waitForBookingConfirmation repite hasta salir de pending_payment', async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce(booking(mockBooking2))
      .mockResolvedValueOnce(makeMockResolvedValueOnceResponse())
      .mockResolvedValueOnce(booking(mockBooking));

    let settled = false;
    const promise = waitForBookingConfirmation(load, makeWaitForBookingConfirmation()).then((value) => {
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