import type { Booking } from '../api/bookings';

const PAID_STATUSES = new Set<Booking['status']>(['confirmed', 'checked_in', 'completed']);

export const isBookingPaid = (booking: Booking): boolean => PAID_STATUSES.has(booking.status);

/** Cobro con tarjeta confirmado (no confundir con reserva en efectivo ya confirmada). */
export const isCardPaymentSettled = (booking: Booking): boolean =>
  booking.paymentMethod === 'card' && isBookingPaid(booking);

export const waitForBookingConfirmation = async (
  load: () => Promise<Booking>,
  options?: { timeoutMs?: number },
): Promise<Booking> => {
  const timeoutMs = options?.timeoutMs ?? 20_000;
  const delaysMs = [0, 600, 1_200, 2_000, 3_000, 4_000, 5_000];
  const started = Date.now();
  let latest: Booking | null = null;

  for (const waitMs of delaysMs) {
    if (Date.now() - started > timeoutMs) break;
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    if (Date.now() - started > timeoutMs) break;
    latest = await load();
    if (latest.status !== 'pending_payment') {
      return latest;
    }
  }
  if (!latest) {
    latest = await load();
  }
  return latest;
};