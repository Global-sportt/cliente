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
  countedCashMinor?: string;
  cashDifferenceMinor?: string;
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
  countedCashMinor: number;
  adjustments?: ShiftAdjustmentInput[];
}

export interface CreateShiftWithdrawalInput {
  amountMinor: number;
  withdrawnByUserId?: string;
  withdrawnByName?: string;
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
): Promise<ShiftWithdrawal> {
  return requestForCurrentSession<ShiftWithdrawal>(
    `${shiftsPath(establishmentId)}/${encodeURIComponent(shiftId)}/withdrawals`,
    { method: 'POST', data: input },
  );
}

export function reopenShift(
  establishmentId: string,
  shiftId: string,
): Promise<Shift> {
  return requestForCurrentSession<Shift>(
    `${shiftsPath(establishmentId)}/${encodeURIComponent(shiftId)}/reopen`,
    { method: 'POST' },
  );
}

export function reassignShiftResponsible(
  establishmentId: string,
  shiftId: string,
  responsibleUserId: string,
): Promise<Shift> {
  return requestForCurrentSession<Shift>(
    `${shiftsPath(establishmentId)}/${encodeURIComponent(shiftId)}/responsible`,
    { method: 'PATCH', data: { responsibleUserId } },
  );
}
