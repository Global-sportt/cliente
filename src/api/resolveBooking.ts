import { ApiError } from './client';
import {
  fetchEstablishmentBooking,
  findEstablishmentBookingInList,
  fetchMyBooking,
  type Booking,
} from './bookings';
import {
  MOCK_DEMO_BOOKING_ID,
  MOCK_ESTABLISHMENT_ID,
  mockGetBooking,
  paymentFlowMockEnabled,
  seedDemoBookingForPublicPay,
} from '../mocks/paymentFlowMock';

export const resolveEstablishmentBooking = async (
  establishmentId: string,
  bookingId: string,
): Promise<Booking> => {
  if (import.meta.env.DEV && paymentFlowMockEnabled()) {
    const mock = mockGetBooking(bookingId);
    if (mock) return mock;
  }
  try {
    return await fetchEstablishmentBooking(establishmentId, bookingId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      const found = await findEstablishmentBookingInList(establishmentId, bookingId);
      if (found) return found;
    }
    throw error;
  }
};

/** Vista pública de pago: mock en dev; con sesión usa `/me/bookings/:id`. */
export const resolvePublicBookingForPayment = async (
  bookingId: string,
): Promise<Booking> => {
  if (import.meta.env.DEV && paymentFlowMockEnabled()) {
    const mock = mockGetBooking(bookingId);
    if (mock) return mock;
    if (bookingId === MOCK_DEMO_BOOKING_ID) {
      return seedDemoBookingForPublicPay(MOCK_ESTABLISHMENT_ID);
    }
  }
  return fetchMyBooking(bookingId);
};

export const resolveBookingForPayment = async (
  bookingId: string,
  establishmentId?: string | null,
): Promise<Booking> => {
  if (import.meta.env.DEV && paymentFlowMockEnabled()) {
    const mock = mockGetBooking(bookingId);
    if (mock) return mock;
  }
  if (establishmentId) {
    try {
      return await resolveEstablishmentBooking(establishmentId, bookingId);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) {
        throw error;
      }
    }
  }
  return fetchMyBooking(bookingId);
};