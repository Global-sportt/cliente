import { requestForCurrentSession } from './client';
import type { Booking, PaymentMethod } from './venue';

/** Estado del aviso interno (entrega), no de la reserva. */
export type BookingNoticeStatus = 'delivered' | 'failed';
export type BookingNoticeRecipientRole = 'staff' | 'owner';

/**
 * Hecho que origina el aviso: la creación y la cancelación de una reserva son
 * avisos distintos y la API los emite siempre (`kind`).
 */
export type BookingNoticeKind = 'created' | 'cancelled';

/**
 * Aviso interno de reserva que la API entrega al Administrador de la sede y,
 * si la sede lo activa, al Dueño. No es la notificación del jugador.
 */
export interface BookingNotice {
  id: string;
  kind: BookingNoticeKind;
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
    /** `null` mientras el destinatario no abrió el aviso. */
    readAt: string | null;
  };
  createdAt: string;
}

/** Recibo del marcado leído; `readAt` no cambia al repetir la llamada. */
export interface BookingNoticeReadReceipt {
  noticeId: string;
  readAt: string;
}

export const bookingNoticeKeys = {
  list: (establishmentId: string) =>
    ['booking-notices', establishmentId] as const,
};

export function fetchBookingNotices(
  establishmentId: string,
  limit = 50,
): Promise<BookingNotice[]> {
  return requestForCurrentSession<BookingNotice[]>(
    `/establishments/${encodeURIComponent(establishmentId)}/booking-notices`,
    { params: { limit } },
  );
}

/**
 * Persiste el leído del destinatario autenticado. La API solo marca la entrega
 * propia (`recipient.readAt`); repetir la llamada devuelve el mismo `readAt`.
 */
export function markBookingNoticeRead(
  establishmentId: string,
  noticeId: string,
): Promise<BookingNoticeReadReceipt> {
  return requestForCurrentSession<BookingNoticeReadReceipt>(
    `/establishments/${encodeURIComponent(establishmentId)}/booking-notices/${encodeURIComponent(noticeId)}/read`,
    { method: 'POST', data: {} },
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
  return requestForCurrentSession<Booking>(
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
  return requestForCurrentSession<Booking>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}/deny`,
    { method: 'POST', data: {} },
  );
}
