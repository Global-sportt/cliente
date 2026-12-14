import { ApiError } from './client';
import {
  fetchEstablishmentBooking,
  findEstablishmentBookingInList,
  fetchMyBooking,
  type Booking,
} from './bookings';
import { paymentFlowMock } from '../mocks/paymentFlow';

export const resolveEstablishmentBooking = async (
  establishmentId: string,
  bookingId: string,
): Promise<Booking> => {
  const flowMock = paymentFlowMock();
  if (flowMock) {
    const mock = flowMock.mockGetBooking(bookingId);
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
  const flowMock = paymentFlowMock();
  if (flowMock) {
    const mock = flowMock.mockGetBooking(bookingId);
    if (mock) return mock;
    if (bookingId === flowMock.MOCK_DEMO_BOOKING_ID) {
      return flowMock.seedDemoBookingForPublicPay(flowMock.MOCK_ESTABLISHMENT_ID);
    }
  }
  return fetchMyBooking(bookingId);
};

export const resolveBookingForPayment = async (
  bookingId: string,
  establishmentId?: string | null,
): Promise<Booking> => {
  const flowMock = paymentFlowMock();
  if (flowMock) {
    const mock = flowMock.mockGetBooking(bookingId);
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