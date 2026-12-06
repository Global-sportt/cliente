import { request } from './client';
import type { BookingStatus, PaymentMethod } from './bookings';

export interface PaymentMethodTotal {
  count: number;
  totalMinor: string;
}

export interface PaymentMethodTotals {
  cash: PaymentMethodTotal;
  transfer: PaymentMethodTotal;
  card: PaymentMethodTotal;
}

export interface PaymentsStatusGroup {
  byMethod: PaymentMethodTotals;
  total: PaymentMethodTotal;
}

/** Fila del ledger de pagos (`GET .../payments` y `movements` en recaudo). */
export interface PaymentLedgerEntry {
  bookingId: string;
  publicCode: string;
  espacio: { id: string; name: string };
  jugador: { id: string; displayName: string | null };
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  totalMinor: string;
  currency: string;
  cancelledAt: string | null;
}

export interface PaymentsPeriodQuery {
  from?: string;
  to?: string;
}

export interface ListPaymentsQuery extends PaymentsPeriodQuery {
  status?: BookingStatus;
  paymentMethod?: PaymentMethod;
  spaceId?: string;
  limit?: number;
  cursor?: string;
}

export interface PaginatedPaymentLedger {
  items: PaymentLedgerEntry[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface PaymentsRecaudoResponse {
  from: string;
  to: string;
  timezone: string;
  currency: string;
  totalsByPaymentMethod: PaymentMethodTotals;
  cancelledInRange: PaymentMethodTotal;
  movements: PaymentLedgerEntry[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface PaymentsSummary {
  from: string;
  to: string;
  timezone: string;
  currency: string;
  totalBookings: number;
  collected: PaymentsStatusGroup;
  cancelled: PaymentsStatusGroup;
  pendingPayment: PaymentMethodTotal;
  expired: PaymentMethodTotal;
}

export const paymentKeys = {
  list: (establishmentId: string, query: ListPaymentsQuery = {}) =>
    ['payments', 'list', establishmentId, query] as const,
  summary: (establishmentId: string, query: PaymentsPeriodQuery = {}) =>
    ['payments', 'summary', establishmentId, query] as const,
  recaudo: (establishmentId: string, query: ListPaymentsQuery = {}) =>
    ['payments', 'recaudo', establishmentId, query] as const,
};

function paymentsQueryParams(
  query: ListPaymentsQuery,
): Record<string, string | undefined> {
  return {
    from: query.from,
    to: query.to,
    status: query.status,
    paymentMethod: query.paymentMethod,
    spaceId: query.spaceId,
    limit: query.limit != null ? String(query.limit) : undefined,
    cursor: query.cursor,
  };
}

const paymentsBase = (establishmentId: string) =>
  `/establishments/${encodeURIComponent(establishmentId)}/payments`;

/** Listado del ledger (`get_establishment_payment_movements`, solo filas). */
export function fetchPaymentsList(
  establishmentId: string,
  query: ListPaymentsQuery = {},
): Promise<PaginatedPaymentLedger> {
  return request<PaginatedPaymentLedger>(paymentsBase(establishmentId), {
    params: paymentsQueryParams(query),
  });
}

/** Resumen por estado y método en el rango local. */
export function fetchPaymentsSummary(
  establishmentId: string,
  query: PaymentsPeriodQuery = {},
): Promise<PaymentsSummary> {
  return request<PaymentsSummary>(`${paymentsBase(establishmentId)}/summary`, {
    params: { from: query.from, to: query.to },
  });
}

/**
 * Recaudo unificado: movimientos del rango + totales cobrados por método
 * (efectivo, transferencia, tarjeta).
 */
export function fetchPaymentsRecaudo(
  establishmentId: string,
  query: ListPaymentsQuery = {},
): Promise<PaymentsRecaudoResponse> {
  return request<PaymentsRecaudoResponse>(`${paymentsBase(establishmentId)}/recaudo`, {
    params: paymentsQueryParams(query),
  });
}

/** Recorre todas las páginas de movimientos del recaudo (mismo rango y filtros). */
export async function fetchAllRecaudoMovements(
  establishmentId: string,
  query: ListPaymentsQuery,
  options?: { pageSize?: number },
): Promise<PaymentLedgerEntry[]> {
  const pageSize = options?.pageSize ?? 100;
  const collected: PaymentLedgerEntry[] = [];
  let cursor: string | undefined;
  let first = true;

  while (first || cursor) {
    first = false;
    const page = await fetchPaymentsRecaudo(establishmentId, {
      ...query,
      limit: pageSize,
      cursor,
    });
    collected.push(...page.movements);
    if (!page.hasMore || !page.nextCursor) break;
    cursor = page.nextCursor;
  }

  return collected;
}

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'transfer', 'card'];

export function emptyPaymentMethodTotals(): PaymentMethodTotals {
  return {
    cash: { count: 0, totalMinor: '0' },
    transfer: { count: 0, totalMinor: '0' },
    card: { count: 0, totalMinor: '0' },
  };
}

export function sumCollectedMinor(totals: PaymentMethodTotals): bigint {
  return PAYMENT_METHODS.reduce(
    (sum, method) => sum + BigInt(totals[method].totalMinor),
    0n,
  );
}

export function sumCollectedCount(totals: PaymentMethodTotals): number {
  return PAYMENT_METHODS.reduce((sum, method) => sum + totals[method].count, 0);
}

export function sortMovementsNewestFirst(
  movements: PaymentLedgerEntry[],
): PaymentLedgerEntry[] {
  return [...movements].sort(
    (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
  );
}

export function sumCancelledMinor(movements: PaymentLedgerEntry[]): bigint {
  return movements.reduce((total, row) => {
    if (row.status !== 'cancelled') return total;
    try {
      return total + BigInt(row.totalMinor);
    } catch {
      return total;
    }
  }, 0n);
}

export interface RecaudoViewModel {
  periodFrom: string;
  periodTo: string;
  timezone: string;
  currency: string;
  totalsByPaymentMethod: PaymentMethodTotals;
  collectedMinor: bigint;
  collectedCount: number;
  cancelledCount: number;
  cancelledMinor: bigint;
  movements: PaymentLedgerEntry[];
}

export function buildRecaudoView(
  data: PaymentsRecaudoResponse | undefined,
  fallback: { from: string; to: string; timezone: string; currency: string },
): RecaudoViewModel {
  const totals = data?.totalsByPaymentMethod ?? emptyPaymentMethodTotals();
  const movements = data?.movements ?? [];
  const cancelledFromApi = data?.cancelledInRange;
  const cancelledCount =
    cancelledFromApi?.count ??
    movements.filter((row) => row.status === 'cancelled').length;
  const cancelledMinor = cancelledFromApi?.totalMinor
    ? BigInt(cancelledFromApi.totalMinor)
    : sumCancelledMinor(movements);

  return {
    periodFrom: data?.from ?? fallback.from,
    periodTo: data?.to ?? fallback.to,
    timezone: data?.timezone ?? fallback.timezone,
    currency: data?.currency ?? fallback.currency,
    totalsByPaymentMethod: totals,
    collectedMinor: sumCollectedMinor(totals),
    collectedCount: sumCollectedCount(totals),
    cancelledCount,
    cancelledMinor,
    movements,
  };
}