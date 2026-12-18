import type { PaymentMethod } from '../api/bookings';
import type { Shift, ShiftClose } from '../api/shifts';
import type { EstablishmentMembership } from '../api/venue';
import { PAYMENT_METHOD_LABEL } from '../dashboard/bookingView';
import { formatClock } from '../dashboard/venueTime';
import { clockMinutes, parseClock, type ShiftInterval } from './day';

/**
 * Reglas de presentación de los turnos por sede.
 *
 * No conceden permisos: `shift:open|close|reopen|reassign` los valida la API y
 * Cerbos. Aquí solo se ordena la lista, se resuelve el nombre del responsable y
 * se leen las fotos de cierre sin recalcular importes que la API ya congeló.
 */

export type ShiftPhase = 'open' | 'closed' | 'reopened';

export const SHIFT_PHASE_LABEL: Record<ShiftPhase, string> = {
  open: 'Abierto',
  closed: 'Cerrado',
  reopened: 'Reabierto',
};

export const SHIFT_PHASE_BADGE: Record<ShiftPhase, string> = {
  open: 'badge-ok',
  closed: 'badge-muted',
  reopened: 'badge-warn',
};

export function shiftPhase(shift: Shift): ShiftPhase {
  const latest = latestClose(shift);
  if (shift.status === 'closed') return 'closed';
  return latest?.reopenedAt ? 'reopened' : 'open';
}

/** El histórico se ordena por `closedAt`; el primero es la última foto. */
export function latestClose(shift: Shift): ShiftClose | null {
  if (shift.closes.length === 0) return null;
  return [...shift.closes].sort((left, right) =>
    right.closedAt.localeCompare(left.closedAt),
  )[0];
}

export function sortShifts(shifts: readonly Shift[]): Shift[] {
  return [...shifts].sort((left, right) =>
    left.startsAt.localeCompare(right.startsAt),
  );
}

export function shiftsForDate(
  shifts: readonly Shift[],
  date: string,
): Shift[] {
  return sortShifts(shifts.filter((shift) => shift.date === date));
}

/** Nombre del responsable con las membresías de la sede; nunca inventa uno. */
export function responsibleName(
  userId: string,
  memberships: readonly EstablishmentMembership[],
): string {
  const membership = memberships.find((item) => item.userId === userId);
  return (
    membership?.user?.displayName?.trim() ||
    membership?.user?.email ||
    `Usuario ${userId.slice(0, 8)}`
  );
}

export interface ShiftPaymentRow {
  method: PaymentMethod;
  label: string;
  bookingsCount: number;
  totalMinor: string;
  adjustmentMinor: string;
}

const METHOD_ORDER: readonly PaymentMethod[] = ['cash', 'transfer', 'card'];

function safeBigInt(value: string): bigint {
  try {
    return BigInt(value);
  } catch {
    return 0n;
  }
}

/** Filas de la foto de cierre, siempre con los tres medios de pago. */
export function shiftPaymentRows(
  close: ShiftClose | null | undefined,
): ShiftPaymentRow[] {
  return METHOD_ORDER.map((method) => {
    const total = close?.paymentTotals.find(
      (item) => item.paymentMethod === method,
    );
    const adjustment = close?.adjustments
      .filter((item) => item.paymentMethod === method)
      .reduce((sum, item) => sum + safeBigInt(item.amountMinor), 0n);
    return {
      method,
      label: PAYMENT_METHOD_LABEL[method],
      bookingsCount: total?.bookingsCount ?? 0,
      totalMinor: total?.totalMinor ?? '0',
      adjustmentMinor: adjustment != null ? adjustment.toString() : '0',
    };
  });
}

export interface CloseTotals {
  bookingsMinor: bigint;
  adjustmentsMinor: bigint;
  totalMinor: bigint;
}

/** Total cobrado = reservas + ajustes; el signo del ajuste lo pone la API. */
export function closeTotals(close: ShiftClose): CloseTotals {
  const bookingsMinor = safeBigInt(close.totalMinor);
  const adjustmentsMinor = safeBigInt(close.adjustmentsTotalMinor);
  return {
    bookingsMinor,
    adjustmentsMinor,
    totalMinor: bookingsMinor + adjustmentsMinor,
  };
}

export interface ShiftCashDisplay {
  openingCashMinor: string;
  cashSalesMinor: string;
  withdrawalsTotalMinor: string;
  shiftTotalMinor: string;
  profitMinor: string;
  expectedCashMinor: string;
  countedCashMinor: string | null;
  cashDifferenceMinor: string | null;
}

function cashField(value: string | undefined, fallback = '0'): string {
  return value != null && value !== '' ? value : fallback;
}

/**
 * Totales de caja congelados por la API. No recalcula ganancia ni diferencia:
 * si la foto es anterior a estos campos, cae a 0.
 */
export function closeCashDisplay(close: ShiftClose): ShiftCashDisplay {
  return {
    openingCashMinor: cashField(close.openingCashMinor),
    cashSalesMinor: cashField(close.cashSalesMinor),
    withdrawalsTotalMinor: cashField(close.withdrawalsTotalMinor),
    shiftTotalMinor: cashField(close.shiftTotalMinor, close.totalMinor),
    profitMinor: cashField(close.profitMinor, close.totalMinor),
    expectedCashMinor: cashField(close.expectedCashMinor),
    countedCashMinor: close.countedCashMinor ?? null,
    cashDifferenceMinor: close.cashDifferenceMinor ?? null,
  };
}

/** Caja en vivo de un turno abierto, tal como la publica la API. */
export function liveCashDisplay(shift: Shift): ShiftCashDisplay {
  return {
    openingCashMinor: cashField(shift.openingCashMinor),
    cashSalesMinor: cashField(shift.cashSalesMinor),
    withdrawalsTotalMinor: cashField(shift.withdrawalsTotalMinor),
    shiftTotalMinor: cashField(shift.shiftTotalMinor, shift.salesTotalMinor),
    profitMinor: cashField(shift.profitMinor, shift.salesTotalMinor),
    expectedCashMinor: cashField(shift.expectedCashMinor),
    countedCashMinor: null,
    cashDifferenceMinor: null,
  };
}

export function withdrawalTaker(withdrawal: {
  withdrawnByName: string | null;
  withdrawnByUserId: string | null;
}): string {
  const name = withdrawal.withdrawnByName?.trim();
  if (name) return name;
  if (withdrawal.withdrawnByUserId) {
    return `Usuario ${withdrawal.withdrawnByUserId.slice(0, 8)}`;
  }
  return 'Sin nombre';
}

export interface CloseHistoryRow {
  shift: Shift;
  close: ShiftClose;
}

/** Todas las fotos de cierre, la más reciente primero; el histórico no se reescribe. */
export function closeHistory(
  shifts: readonly Shift[],
): CloseHistoryRow[] {
  const rows: CloseHistoryRow[] = [];
  for (const shift of shifts) {
    for (const close of shift.closes) {
      rows.push({ shift, close });
    }
  }
  return rows.sort((left, right) =>
    right.close.closedAt.localeCompare(left.close.closedAt),
  );
}

/** Turnos que solapan un intervalo `HH:MM` de la sede (extremos opcionales). */
export function filterShiftsByInterval(
  shifts: readonly Shift[],
  { from = '', to = '' }: ShiftInterval,
  timeZone: string,
): Shift[] {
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

/** Horario del turno en la zona de la sede, p. ej. `10:00 – 14:00`. */
export function shiftSchedule(
  shift: Pick<Shift, 'startsAt' | 'endsAt'>,
  timeZone: string,
): string {
  return `${formatClock(shift.startsAt, timeZone)} – ${formatClock(
    shift.endsAt,
    timeZone,
  )}`;
}

const SHIFT_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Hora local `HH:MM` en minutos. `24:00` solo vale como fin (1440); la API
 * rechaza turnos que cruzan medianoche, así que el alta tampoco los ofrece.
 */
export function parseShiftTime(
  value: string,
  options: { allowEndOfDay?: boolean } = {},
): number | null {
  const trimmed = value.trim();
  if (trimmed === '24:00') return options.allowEndOfDay ? 1440 : null;
  const match = SHIFT_TIME_PATTERN.exec(trimmed);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Pesos enteros a unidades menores. Vacío vale 0. Acepta puntos de miles
 * (`50.000`) y rechaza centavos, signos y texto.
 */
export function pesosToMinor(value: string): number | null {
  const trimmed = value.trim().replace(/\./g, '').replace(/\s/g, '');
  if (trimmed === '') return 0;
  if (!/^\d+$/.test(trimmed)) return null;
  const pesos = Number(trimmed);
  if (!Number.isSafeInteger(pesos)) return null;
  const minor = pesos * 100;
  if (!Number.isSafeInteger(minor)) return null;
  return minor;
}

/** Mensaje de validación del alta de turno, o `null` si el rango es válido. */
export function shiftTimeError(startTime: string, endTime: string): string | null {
  const start = parseShiftTime(startTime);
  const end = parseShiftTime(endTime, { allowEndOfDay: true });
  if (start == null) return 'La hora de inicio debe ser HH:MM (00:00–23:59).';
  if (end == null) return 'La hora de fin debe ser HH:MM o 24:00.';
  if (end <= start) return 'La hora de fin debe ser posterior a la de inicio.';
  return null;
}
