import { ApiError } from '../api/client';
import { apiMessage } from '../api/establishments';

/**
 * Copy del alta de reservas para los rechazos que la API distingue con un
 * código propio. Todo lo demás conserva el mensaje del servidor: aquí solo se
 * traduce lo que necesita una acción concreta de quien agenda.
 */

/**
 * `422 CARD_PAYMENT_TOTAL_REQUIRED` (`BookingInsertService.buildDraft`): un
 * código de descuento del 100 % o una tarifa de cero dejan la reserva con
 * tarjeta en total cero y la pasarela no puede cobrar cero. Efectivo y
 * transferencia sí admiten ese total, así que la salida es quitar el descuento
 * o cambiar el medio de pago.
 */
export function bookingCreateErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'CARD_PAYMENT_TOTAL_REQUIRED') {
    return 'Con tarjeta el total debe ser mayor que cero: quita el código de descuento o cobra en efectivo o por transferencia.';
  }
  return apiMessage(error);
}
