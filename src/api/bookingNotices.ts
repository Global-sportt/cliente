import { request } from './client';
import type { Booking, PaymentMethod } from './venue';

/** Estado del aviso interno (entrega), no de la reserva. */
export type BookingNoticeStatus = 'delivered' | 'failed';
export type BookingNoticeRecipientRole = 'staff' | 'owner';

/**
 * Hecho que origina el aviso: la creación y la cancelación de una reserva son
 * avisos distintos. El campo es opcional para tolerar una API que aún no lo
 * publica; sin él se asume `created`.
 */
export type BookingNoticeKind = 'created' | 'cancelled';

/**
 * Aviso interno de reserva que la API entrega al Administrador de la sede y,
 * si la sede lo activa, al Dueño. No es la notificación del jugador.
 */
export interface BookingNotice {
  id: string;
  kind?: BookingNoticeKind;
  status: BookingNoticeStatus;
  attempts: number;
  failureReason: string | null;
  nextAttemptAt: string | null;
  establishmentId: string;
  bookingId: string;
  bookingPublicCode: string;
  space: { id: string; name: string };
  client: { id: string; displayName: string | null };
  startsAt: string;
  endsAt: string;
  totalMinor: string;
  currency: string;
  paymentMethod: PaymentMethod;
  recipient: {
    role: BookingNoticeRecipientRole;
    status: BookingNoticeStatus;
    readAt?: string | null;
  };
  createdAt: string;
}

export const bookingNoticeKeys = {
  list: (establishmentId: string) =>
    ['booking-notices', establishmentId] as const,
};

export function fetchBookingNotices(
  establishmentId: string,
  limit = 50,
): Promise<BookingNotice[]> {
  return request<BookingNotice[]>(
    `/establishments/${encodeURIComponent(establishmentId)}/booking-notices`,
    { params: { limit } },
  );
}

/**
 * Aprobar desde el aviso usa `booking:confirm`; es la misma transición a
 * `confirmed` que `PATCH .../status`, que exige `booking:manage`.
 */
export function approveBookingNotice(
  establishmentId: string,
  bookingId: string,
): Promise<Booking> {
  return request<Booking>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}/approve`,
    { method: 'POST', data: {} },
  );
}

/**
 * Denegar desde el aviso usa `booking:cancel` y cancela la reserva, por lo que
 * la franja vuelve a quedar libre.
 */
export function denyBookingNotice(
  establishmentId: string,
  bookingId: string,
): Promise<Booking> {
  return request<Booking>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}/deny`,
    { method: 'POST', data: {} },
  );
}
