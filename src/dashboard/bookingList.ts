import type { Booking } from '../api/venue';

/** Una sola fila por id; gana la última versión de la lista. */
export function dedupeBookingsById(bookings: Booking[]): Booking[] {
  const map = new Map<string, Booking>();
  for (const booking of bookings) {
    map.set(booking.id, booking);
  }
  return [...map.values()];
}

/** Mezcla reservas por id (las de `updates` reemplazan las existentes). */
export function upsertBookings(current: Booking[], updates: Booking[]): Booking[] {
  const map = new Map(current.map((booking) => [booking.id, booking]));
  for (const booking of updates) {
    map.set(booking.id, booking);
  }
  return [...map.values()];
}

/** Una reserva `pending_payment` abierta para ese jugador en la sede. */
export function findPlayerPendingBooking(
  bookings: Booking[],
  playerId: string,
): Booking | undefined {
  return bookings.find(
    (booking) => booking.playerId === playerId && booking.status === 'pending_payment',
  );
}

/** El panel de operación no lista reservas canceladas. */
export function bookingsForOperationsPanel(bookings: Booking[]): Booking[] {
  return bookings.filter((booking) => booking.status !== 'cancelled');
}

export function removeBookingById(bookings: Booking[], bookingId: string): Booking[] {
  return bookings.filter((booking) => booking.id !== bookingId);
}