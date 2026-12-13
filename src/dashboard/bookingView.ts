import type {
  Booking,
  BookingStatus,
  EstablishmentCustomer,
  EstablishmentMembership,
  PaymentMethod,
} from '../api/venue';
import type { ChartPoint, ChartRange, CourtItem, SportKind } from './model';
import { dateInTimeZone, formatDayLabel, formatSchedule, shiftDate } from './venueTime';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
};

export const STATUS_LABEL: Record<BookingStatus, string> = {
  pending_payment: 'Pendiente de pago',
  confirmed: 'Confirmada',
  checked_in: 'En cancha',
  completed: 'Completada',
  cancelled: 'Cancelada',
  expired: 'Pendiente',
  no_show: 'No asistió',
};

/** Texto corto en botones de cambio de estado (puede diferir de la etiqueta de listado). */
export const STATUS_ACTION_LABEL: Partial<Record<BookingStatus, string>> = {
  confirmed: 'Confirmada',
  cancelled: 'Cancelada',
  expired: 'Pendiente',
  checked_in: 'En cancha',
  completed: 'Completada',
  no_show: 'No asistió',
};

export const STATUS_ACTION_CLASS: Partial<Record<BookingStatus, string>> = {
  confirmed: 'dash-status-btn--confirm',
  cancelled: 'dash-status-btn--cancel',
  expired: 'dash-status-btn--pending',
  checked_in: 'dash-status-btn--checkin',
  completed: 'dash-status-btn--complete',
  no_show: 'dash-status-btn--noshow',
};

/** Statuses the API counts as venue revenue. */
export const REVENUE_STATUSES = new Set<BookingStatus>([
  'confirmed',
  'checked_in',
  'completed',
  'no_show',
]);

/** Same graph the API enforces on PATCH .../status. */
export const NEXT_STATUSES: Record<BookingStatus, readonly BookingStatus[]> = {
  pending_payment: ['confirmed', 'cancelled', 'expired'],
  confirmed: ['checked_in', 'cancelled', 'no_show'],
  checked_in: ['completed'],
  completed: [],
  cancelled: [],
  expired: [],
  no_show: [],
};

export interface BookingView {
  id: string;
  publicCode: string;
  court: string;
  when: string;
  schedule: string;
  priceLabel: string;
  client: string;
  administrator: string | null;
  status: BookingStatus;
  statusLabel: string;
  sport: SportKind;
}

export function personName(
  displayName: string | null | undefined,
  email: string | undefined,
  fallback: string,
): string {
  const name = displayName?.trim();
  if (name) return name;
  if (email) return email;
  return fallback;
}

export function toBookingView(
  booking: Booking,
  timeZone: string,
  courts: CourtItem[],
  customers: EstablishmentCustomer[],
  memberships: EstablishmentMembership[],
  priceLabel: string,
): BookingView {
  const court = courts.find((item) => item.id === booking.spaceId);
  const customer = customers.find((item) => item.id === booking.playerId);
  const member = memberships.find((item) => item.userId === booking.createdByUserId);
  const range = formatSchedule(booking.startsAt, booking.endsAt, timeZone);
  return {
    id: booking.id,
    publicCode: booking.publicCode,
    court: court?.name ?? 'Cancha',
    when: range.when,
    schedule: range.schedule,
    priceLabel,
    client: personName(customer?.displayName, customer?.email, 'Jugador'),
    administrator: member
      ? personName(member.user?.displayName, member.user?.email, 'Equipo de la sede')
      : null,
    status: booking.status,
    statusLabel: STATUS_LABEL[booking.status],
    sport: court?.sport ?? 'padel',
  };
}

/**
 * Reservas e ingresos del mes en curso.
 *
 * `reservations` cuenta las reservas del mes; `income` solo suma las cobradas
 * en la moneda de la sede, porque un acumulado con monedas distintas no
 * significa nada y se rotula con una sola. Una reserva histórica en otra
 * moneda sigue contando como reserva, no como ingreso de la sede.
 */
export function monthSummary(
  bookings: Booking[],
  timeZone: string,
  today: string,
  currency?: string | null,
) {
  const prefix = today.slice(0, 7);
  let reservations = 0;
  let income = 0n;
  for (const booking of bookings) {
    const day = dateInTimeZone(timeZone, new Date(booking.startsAt));
    if (!day.startsWith(prefix)) continue;
    reservations += 1;
    if (!REVENUE_STATUSES.has(booking.status)) continue;
    if (currency && booking.currency !== currency) continue;
    income += BigInt(booking.totalMinor);
  }
  return { reservations, income };
}

export function chartFromBookings(
  bookings: Booking[],
  timeZone: string,
  today: string,
): Record<ChartRange, ChartPoint[]> {
  const counts = new Map<string, number>();
  for (const booking of bookings) {
    const day = dateInTimeZone(timeZone, new Date(booking.startsAt));
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return {
    '7': bucket(counts, today, 7, 1),
    '30': bucket(counts, today, 30, 5),
    '90': bucket(counts, today, 90, 15),
  };
}

function bucket(
  counts: Map<string, number>,
  today: string,
  days: number,
  size: number,
): ChartPoint[] {
  const keys: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    keys.push(shiftDate(today, -offset));
  }
  const points: ChartPoint[] = [];
  for (let index = 0; index < keys.length; index += size) {
    const slice = keys.slice(index, index + size);
    const value = slice.reduce((sum, key) => sum + (counts.get(key) ?? 0), 0);
    points.push({ label: formatDayLabel(slice[0]), value });
  }
  return points;
}
