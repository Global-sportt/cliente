import { ApiError } from './client';
import {
  fetchMyBookings,
  type Booking,
  type BookingListQuery,
  type PaginatedBookings,
} from './bookings';

/**
 * Enlace de pago desde la ficha pública.
 *
 * `/pagar/reserva/:id` resuelve la reserva con `GET /me/bookings/:id`, es decir
 * solo para el jugador dueño de la sesión. Por eso la ficha no ofrece ningún
 * enlace de pago «público»: muestra el enlace únicamente cuando la propia
 * persona tiene una reserva pendiente de pago en esa sede. No se listan
 * códigos, fechas ni importes de la reserva.
 */

export const MY_PENDING_BOOKING_PAGE_SIZE = 50;
/** Tope de páginas propias revisadas: no se recorre el histórico completo. */
export const MY_PENDING_BOOKING_MAX_PAGES = 3;

/** Una reserva paga por el jugador en esta sede y todavía pendiente. */
export function isPayablePendingBooking(
  booking: Booking,
  establishmentId: string,
): boolean {
  return (
    Boolean(establishmentId) &&
    booking.establishmentId === establishmentId &&
    booking.status === 'pending_payment' &&
    booking.paymentMethod === 'card'
  );
}

export type FetchMyBookingsPage = (
  query: Pick<BookingListQuery, 'status' | 'limit' | 'cursor'>,
) => Promise<PaginatedBookings>;

/**
 * Busca en las reservas propias pendientes de pago la primera de esta sede.
 * El filtro de estado lo aplica el servidor y el recorrido está acotado.
 */
export async function findMyPendingPayableBooking(
  establishmentId: string,
  fetchPage: FetchMyBookingsPage = fetchMyBookings,
): Promise<Booking | null> {
  if (!establishmentId) return null;

  let cursor: string | undefined;
  const seenCursors = new Set<string>();

  for (let page = 0; page < MY_PENDING_BOOKING_MAX_PAGES; page += 1) {
    const result = await fetchPage({
      status: 'pending_payment',
      limit: MY_PENDING_BOOKING_PAGE_SIZE,
      cursor,
    });

    const match = result.items.find((booking) =>
      isPayablePendingBooking(booking, establishmentId),
    );
    if (match) return match;

    const next = result.nextCursor ?? undefined;
    if (!result.hasMore || !next || seenCursors.has(next)) break;
    seenCursors.add(next);
    cursor = next;
  }

  return null;
}

/**
 * Variante de la ficha pública: sin sesión válida no hay enlace. Un 401/403
 * (sesión vencida o sin permiso) se trata como «no hay reserva»; cualquier
 * otro fallo se propaga para que la consulta lo reporte.
 */
export async function findVenuePaymentBooking(
  establishmentId: string,
  fetchPage: FetchMyBookingsPage = fetchMyBookings,
): Promise<Booking | null> {
  try {
    return await findMyPendingPayableBooking(establishmentId, fetchPage);
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403 || error.status === 404)
    ) {
      return null;
    }
    throw error;
  }
}
