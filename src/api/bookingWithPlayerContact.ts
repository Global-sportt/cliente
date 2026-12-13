import {
  mockGetBooking,
  mockGetBookingWithPlayerContact,
  paymentFlowMockEnabled,
} from '../mocks/paymentFlowMock';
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
  if ((import.meta.env.DEV && paymentFlowMockEnabled()) && mockGetBooking(bookingId)) {
    return Promise.resolve(mockGetBookingWithPlayerContact(bookingId));
  }
  return request<BookingWithPlayerContact>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}/with-player-contact`,
  );
}
