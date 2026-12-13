import { paymentFlowMock } from '../mocks/paymentFlow';
import { request } from './client';
import type { Booking } from './venue';

export interface BookingWithPlayerContact extends Booking {
  playerEmail: string;
  playerPhone: string | null;
}

export const bookingPlayerContactKeys = {
  one: (establishmentId: string, bookingId: string) =>
    ['booking-player-contact', establishmentId, bookingId] as const,
};

export function fetchBookingWithPlayerContact(
  establishmentId: string,
  bookingId: string,
): Promise<BookingWithPlayerContact> {
  const flowMock = paymentFlowMock();
  if (flowMock?.mockGetBooking(bookingId)) {
    return Promise.resolve(flowMock.mockGetBookingWithPlayerContact(bookingId));
  }
  return request<BookingWithPlayerContact>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}/with-player-contact`,
  );
}
