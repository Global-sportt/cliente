/** Ruta pública única donde el cliente completa el pago con tarjeta. */
export function bookingPaymentPath(bookingId: string): string {
  return `/pagar/reserva/${encodeURIComponent(bookingId)}`;
}

export function absoluteBookingPaymentUrl(bookingId: string): string {
  const path = bookingPaymentPath(bookingId);
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path}`;
}