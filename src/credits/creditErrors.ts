import { ApiError } from '../api/client';
import { apiMessage } from '../api/establishments';

/** `details.reason` de un `409 BOOKING_NOT_CREDITABLE` que la API distingue. */
function bookingNotCreditableReason(error: ApiError): string | null {
  const details = error.problem.details;
  if (!details || typeof details !== 'object') return null;
  const reason = (details as { reason?: unknown }).reason;
  return typeof reason === 'string' ? reason : null;
}

/**
 * Mensaje accionable para el formulario: los errores de red/API pasan por el
 * normalizador del portal; los fallos locales (validación, cuota) conservan su
 * texto para no ocultar la causa.
 *
 * `BOOKING_NOT_CREDITABLE` con `reason: CARD_PAYMENT_ALREADY_PAID` es el caso de
 * una reserva ya cobrada en la pasarela: no deja saldo pendiente, así que no
 * hay nada que abrir como cuenta por cobrar y conviene decirlo así.
 */
export function creditErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (
      error.code === 'BOOKING_NOT_CREDITABLE' &&
      bookingNotCreditableReason(error) === 'CARD_PAYMENT_ALREADY_PAID'
    ) {
      return 'Esta reserva ya se cobró con tarjeta: no queda saldo por cobrar, así que no hace falta abrir un crédito.';
    }
    return apiMessage(error);
  }
  if (error instanceof Error && error.message) return error.message;
  return 'No pudimos completar la solicitud.';
}
