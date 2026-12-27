import { requestForCurrentSession } from './client';

/**
 * Turnos por sede (`/establishments/:id/shifts`).
 *
 * Contrato de `api-cu-turnos` (`/tmp/cu-turnos.md`): un turno es una franja
 * operativa del día local con un responsable autorizado. Abrir y reasignar es
 * de dueño/plataforma; el cierre congela una foto inmutable que el histórico
 * nunca reescribe. La API decide los 409 (`SHIFT_OVERLAP`, `SHIFT_ALREADY_CLOSED`,
 * `SHIFT_ALREADY_OPEN`); la UI solo los muestra.
 */
export type ShiftStatus = 'open' | 'closed';

export interface ShiftClosePaymentTotal {
  paymentMethod: string;
  bookingsCount: number;
  totalMinor: string;
}

export interface ShiftAdjustment {
  paymentMethod: string;
  amountMinor: string;
  reason: string;
}

export interface ShiftWithdrawal {
  id: string;
  openingVersion: number;
  amountMinor: string;
  withdrawnAt: string;
  recordedByUserId: string;
  withdrawnByUserId: string | null;
  withdrawnByName: string | null;
}

export interface ShiftClose {
  id: string;
  closedAt: string;
  closedByUserId: string;
  responsibleUserId: string;
  reopenedAt: string | null;
  reopenedByUserId: string | null;
  bookingsCount: number;
  noShowCount: number;
  cancelledCount: number;
  totalMinor: string;
  adjustmentsTotalMinor: string;
  currency: string;
  openingCashMinor?: string;
  cashSalesMinor?: string;
  withdrawalsTotalMinor?: string;
  refundsTotalMinor?: string;
  shiftTotalMinor?: string;
  profitMinor?: string;
  expectedCashMinor?: string;
  verifiedOpeningCashMinor?: string | null;
  cashCountId?: string | null;
  declaredCashMinor?: string | null;
  declaredAt?: string | null;
  /** `null` en cierres históricos anteriores al arqueo. */
  countedCashMinor?: string | null;
  /** `null` en cierres históricos anteriores al arqueo. */
  cashDifferenceMinor?: string | null;
  paymentTotals: ShiftClosePaymentTotal[];
  adjustments: ShiftAdjustment[];
}

export interface Shift {
  id: string;
  establishmentId: string;
  date: string;
  startsAt: string;
  endsAt: string;
  status: ShiftStatus;
  responsibleUserId: string;
  /** Versión de la apertura; cambia al reabrir, reasignar o cambiar el efectivo. */
  openingVersion?: number;
  /** Declaración de conteo pendiente de verificación independiente. */
  pendingCashCountId?: string | null;
  openedAt: string;
  openedByUserId: string;
  closedAt: string | null;
  closedByUserId: string | null;
  /** Efectivo con el que abrió la caja, en unidades menores. Ausente en respuestas viejas. */
  openingCashMinor?: string;
  withdrawals?: ShiftWithdrawal[];
  withdrawalsTotalMinor?: string;
  cashSalesMinor?: string;
  refundsTotalMinor?: string;
  salesTotalMinor?: string;
  shiftTotalMinor?: string;
  profitMinor?: string;
  expectedCashMinor?: string;
  closes: ShiftClose[];
}

export interface CreateShiftInput {
  date: string;
  startTime: string;
  endTime: string;
  responsibleUserId: string;
  openingCashMinor?: number;
}

export interface ShiftAdjustmentInput {
  paymentMethod: 'cash' | 'transfer' | 'card';
  amountMinor: number;
  reason: string;
}

export interface CloseShiftInput {
  /** Entero seguro o cadena decimal exacta cuando supera el rango seguro. */
  countedCashMinor: number | string;
  openingVersion: number;
  withdrawalsTotalMinor: string;
  cashSalesMinor: string;
  cashCountId?: string;
  adjustments?: ShiftAdjustmentInput[];
}

export interface CreateShiftWithdrawalInput {
  openingVersion: number;
  amountMinor: number;
  withdrawnByUserId?: string;
  withdrawnByName?: string;
}

export interface ReopenShiftInput {
  closeId: string;
  verifiedOpeningCashMinor?: number;
}

export interface ReassignShiftInput {
  openingVersion: number;
  responsibleUserId: string;
}

export const shiftKeys = {
  venue: (establishmentId: string) => ['shifts', establishmentId] as const,
  list: (establishmentId: string, from: string, to: string) =>
    [...shiftKeys.venue(establishmentId), from, to] as const,
};

function shiftsPath(establishmentId: string): string {
  return `/establishments/${encodeURIComponent(establishmentId)}/shifts`;
}

export function fetchShifts(
  establishmentId: string,
  from: string,
  to: string,
): Promise<Shift[]> {
  return requestForCurrentSession<Shift[]>(shiftsPath(establishmentId), { params: { from, to } });
}

export function openShift(
  establishmentId: string,
  input: CreateShiftInput,
): Promise<Shift> {
  return requestForCurrentSession<Shift>(shiftsPath(establishmentId), {
    method: 'POST',
    data: input,
  });
}

export function closeShift(
  establishmentId: string,
  shiftId: string,
  input: CloseShiftInput,
): Promise<Shift> {
  return requestForCurrentSession<Shift>(
    `${shiftsPath(establishmentId)}/${encodeURIComponent(shiftId)}/close`,
    { method: 'POST', data: input },
  );
}

export function fetchShiftWithdrawals(
  establishmentId: string,
  shiftId: string,
): Promise<ShiftWithdrawal[]> {
  return requestForCurrentSession<ShiftWithdrawal[]>(
    `${shiftsPath(establishmentId)}/${encodeURIComponent(shiftId)}/withdrawals`,
  );
}

export function createShiftWithdrawal(
  establishmentId: string,
  shiftId: string,
  input: CreateShiftWithdrawalInput,
  idempotencyKey: string,
): Promise<ShiftWithdrawal> {
  return requestForCurrentSession<ShiftWithdrawal>(
    `${shiftsPath(establishmentId)}/${encodeURIComponent(shiftId)}/withdrawals`,
    {
      method: 'POST',
      data: input,
      headers: { 'Idempotency-Key': idempotencyKey },
    },
  );
}

export function reopenShift(
  establishmentId: string,
  shiftId: string,
  input: ReopenShiftInput,
): Promise<Shift> {
  return requestForCurrentSession<Shift>(
    `${shiftsPath(establishmentId)}/${encodeURIComponent(shiftId)}/reopen`,
    { method: 'POST', data: input },
  );
}

export function reassignShiftResponsible(
  establishmentId: string,
  shiftId: string,
  input: ReassignShiftInput,
): Promise<Shift> {
  return requestForCurrentSession<Shift>(
    `${shiftsPath(establishmentId)}/${encodeURIComponent(shiftId)}/responsible`,
    { method: 'PATCH', data: input },
  );
}
