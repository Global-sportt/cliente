import { request } from './client';
import { paymentFlowMock } from '../mocks/paymentFlow';
import type { BookingStatus, PaymentMethod } from './venue';

/**
 * `GET /me/bookings/:id/transfer-instructions`.
 *
 * Solo el jugador dueño de una reserva pendiente de pago por transferencia
 * recibe la llave; cualquier otro caso responde 404 o 409 sin exponerla. La
 * llave es la copia congelada al crear la reserva: rotarla después no cambia
 * el dato de esta reserva.
 */
export interface TransferInstructions {
  bookingId: string;
  publicCode: string;
  paymentMethod: PaymentMethod;
  status: BookingStatus;
  totalMinor: string;
  currency: string;
  expiresAt: string | null;
  transferKey: string;
}

export const bookingTransferKeys = {
  one: (bookingId: string) =>
    ['booking-transfer-instructions', bookingId] as const,
};

export function fetchBookingTransferInstructions(
  bookingId: string,
): Promise<TransferInstructions> {
  // La llave demo solo puede existir en desarrollo: se inlinea el guard para
  // que el bundle de producción no arrastre la constante `DEMO-LLAVE-0001`.
  const flowMock = paymentFlowMock();
  if (flowMock) {
    const mock = flowMock.mockGetBooking(bookingId);
    if (mock) {
      return Promise.resolve({
        bookingId: mock.id,
        publicCode: mock.publicCode,
        paymentMethod: mock.paymentMethod,
        status: mock.status,
        totalMinor: mock.totalMinor,
        currency: mock.currency,
        expiresAt: mock.expiresAt,
        transferKey: flowMock.MOCK_TRANSFER_KEY,
      });
    }
  }

  return request<TransferInstructions>(
    `/me/bookings/${encodeURIComponent(bookingId)}/transfer-instructions`,
  );
}
