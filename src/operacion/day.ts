import type { Agenda, AgendaBooking, BookingStatus } from '../api/venue';

/**
 * Agenda diaria de la sede: reservas del día, su resumen y el filtro por
 * intervalo horario. Los turnos operativos (abrir/cerrar/reasignar) viven en
 * `operacion/shifts.ts`; este módulo solo lee la agenda que publica la API.
 */

export const REVENUE_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'confirmed',
  'checked_in',
  'completed',
  'no_show',
]);

export interface AgendaBookingRow {
  id: string;
  publicCode: string;
  spaceId: string;
  spaceName: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  totalMinor: string;
  currency: string;
  playerName: string;
}

export function buildShifts(agenda: Agenda | undefined): AgendaBookingRow[] {
  if (!agenda) return [];
  const rows: AgendaBookingRow[] = [];
  for (const space of agenda.spaces) {
    for (const booking of space.bookings) {
      rows.push(toShift(booking, space.name));
    }
  }
  return rows.sort(
    (left, right) =>
      left.startsAt.localeCompare(right.startsAt) ||
      left.spaceName.localeCompare(right.spaceName, 'es'),
  );
}

function toShift(booking: AgendaBooking, spaceName: string): AgendaBookingRow {
  return {
    id: booking.id,
    publicCode: booking.publicCode,
    spaceId: booking.space.id,
    spaceName: booking.space.name || spaceName,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    status: booking.status,
    totalMinor: booking.totalMinor,
    currency: booking.currency,
    playerName: booking.player.displayName?.trim() || booking.player.email,
  };
}

export interface DayShiftSummary {
  total: number;
  cancelled: number;
  revenueMinor: bigint;
  byStatus: Record<BookingStatus, number>;
}

const EMPTY_BY_STATUS: Record<BookingStatus, number> = {
  pending_payment: 0,
  confirmed: 0,
  checked_in: 0,
  completed: 0,
  cancelled: 0,
  expired: 0,
  no_show: 0,
};

export function summarizeShifts(
  shifts: readonly AgendaBookingRow[],
): DayShiftSummary {
  const byStatus = { ...EMPTY_BY_STATUS };
  let revenueMinor = 0n;
  for (const shift of shifts) {
    byStatus[shift.status] += 1;
    if (REVENUE_STATUSES.has(shift.status)) {
      try {
        revenueMinor += BigInt(shift.totalMinor);
      } catch {
        // Un importe corrupto no debe romper el resumen del día.
      }
    }
  }
  return {
    total: shifts.length,
    cancelled: byStatus.cancelled,
    revenueMinor,
    byStatus,
  };
}

/** Minutos desde medianoche en la zona de la sede (para filtrar por intervalo). */
export function clockMinutes(instant: string, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instant));
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
}

const CLOCK_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** `HH:MM` (24 h) → minutos, o `null` si el valor no es una hora válida. */
export function parseClock(value: string): number | null {
  const match = CLOCK_PATTERN.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export interface ShiftInterval {
  from?: string;
  to?: string;
}

/**
 * Reservas dentro de un intervalo horario (`HH:MM`, hora de la sede).
 * Un extremo vacío no acota; un valor inválido se ignora. Si `from` es mayor
 * que `to` el intervalo no encierra ninguna reserva y devuelve lista vacía.
 */
export function filterShiftsByInterval<T extends { startsAt: string; endsAt: string }>(
  shifts: readonly T[],
  { from = '', to = '' }: ShiftInterval,
  timeZone: string,
): T[] {
  const fromMinutes = from.trim() ? parseClock(from) : null;
  const toMinutes = to.trim() ? parseClock(to) : null;
  if (fromMinutes != null && toMinutes != null && fromMinutes > toMinutes) {
    return [];
  }
  if (fromMinutes == null && toMinutes == null) return [...shifts];
  return shifts.filter((shift) => {
    const start = clockMinutes(shift.startsAt, timeZone);
    const end = clockMinutes(shift.endsAt, timeZone);
    if (fromMinutes != null && end <= fromMinutes) return false;
    if (toMinutes != null && start >= toMinutes) return false;
    return true;
  });
}

export function cancelledShifts(
  shifts: readonly AgendaBookingRow[],
): AgendaBookingRow[] {
  return shifts.filter((shift) => shift.status === 'cancelled');
}
