import type { Booking } from '../api/bookings';

/**
 * Estados del retorno de DaviPay.
 *
 * La pasarela devuelve al cliente a `/reservas/:bookingId`; el estado real se
 * lee de la API, nunca de la URL. Así un enlace manipulado no puede declarar un
 * pago como exitoso.
 */
export type PaymentReturnState = 'paid' | 'pending' | 'failed' | 'unavailable';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PAID_STATUSES: ReadonlySet<Booking['status']> = new Set([
  'confirmed',
  'checked_in',
  'completed',
]);

const FAILED_STATUSES: ReadonlySet<Booking['status']> = new Set([
  'cancelled',
  'expired',
]);

/** Un id de reserva solo se acepta como UUID: nada de rutas ni URLs externas. */
export function isBookingId(value: string | null | undefined): boolean {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function paymentReturnState(
  booking: Pick<Booking, 'status' | 'paymentMethod'>,
): PaymentReturnState {
  if (booking.paymentMethod !== 'card') return 'unavailable';
  if (PAID_STATUSES.has(booking.status)) return 'paid';
  if (booking.status === 'pending_payment') return 'pending';
  if (FAILED_STATUSES.has(booking.status)) return 'failed';
  return 'unavailable';
}

export interface PaymentReturnCopy {
  title: string;
  message: string;
  tone: 'success' | 'info' | 'warning';
}

export function paymentReturnCopy(state: PaymentReturnState): PaymentReturnCopy {
  switch (state) {
    case 'paid':
      return {
        title: 'Pago confirmado',
        message: 'El cobro se acreditó y la reserva quedó confirmada.',
        tone: 'success',
      };
    case 'pending':
      return {
        title: 'Estamos confirmando tu pago',
        message:
          'La reserva sigue pendiente de pago. La pasarela puede tardar unos segundos; el estado se actualiza solo.',
        tone: 'info',
      };
    case 'failed':
      return {
        title: 'El pago no se completó',
        message:
          'La reserva venció o se canceló porque el cobro no se confirmó. Puedes volver a intentarlo con otra reserva.',
        tone: 'warning',
      };
    default:
      return {
        title: 'Estado de tu reserva',
        message: 'La reserva no tiene un pago digital en curso.',
        tone: 'info',
      };
  }
}

/** Solo se arma un enlace interno con un UUID válido; nunca con lo que traiga la URL. */
export function retryPaymentPath(bookingId: string | null | undefined): string | null {
  return isBookingId(bookingId) ? `/pagar/reserva/${bookingId}` : null;
}
