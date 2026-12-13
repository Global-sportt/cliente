import { request } from './client';
import type { BookingStatus, PaymentMethod } from './bookings';

/**
 * Resumen mensual de la sede.
 *
 * Contrato de `GET /establishments/:establishmentId/reports/monthly?month=YYYY-MM`
 * (permiso `report:read` de la sede; solo dueño o Maestro). El servidor resuelve
 * el mes local de la sede, agrupa las reservas no canceladas por método con su
 * valor final e informa las canceladas aparte. El portal no recalcula nada de
 * eso: pinta lo que devuelve la API.
 */
export interface ReportMethodTotals {
  count: number;
  amountMinor: string;
}

export interface ReportPaymentBreakdown {
  cash: ReportMethodTotals;
  transfer: ReportMethodTotals;
  card: ReportMethodTotals;
}

export interface ReportPaymentSummary {
  count: number;
  amountMinor: string;
  byPaymentMethod: ReportPaymentBreakdown;
}

export interface MonthlyReportBooking {
  id: string;
  publicCode: string;
  space: { id: string; name: string };
  /** Día local de la sede (`YYYY-MM-DD`). */
  date: string;
  /** Hora local `HH:MM` del inicio. */
  startTime: string;
  /** Hora local `HH:MM` del fin. */
  endTime: string;
  startsAt: string;
  endsAt: string;
  customer: {
    id: string;
    displayName: string | null;
    email: string;
  };
  originalMinor: string;
  discountMinor: string;
  finalMinor: string;
  paymentMethod: PaymentMethod;
  status: BookingStatus;
  currency: string;
}

export interface MonthlyReportResponse {
  /** Mes resuelto por el servidor (`YYYY-MM`). */
  month: string;
  period: {
    from: string;
    to: string;
    timezone: string;
    currency: string;
  };
  summary: {
    nonCancelled: ReportPaymentSummary;
    cancelled: ReportPaymentSummary;
  };
  /** Todas las reservas del mes, incluidas las canceladas. */
  bookings: MonthlyReportBooking[];
}

export const monthlyReportKeys = {
  monthly: (establishmentId: string, month: string | null) =>
    ['reports', 'monthly', establishmentId, month ?? 'current'] as const,
};

/**
 * Mes local de la sede (`YYYY-MM`). Sin `month` la API usa el mes actual en la
 * zona horaria de la sede, nunca el del servidor.
 */
export function fetchMonthlyReport(
  establishmentId: string,
  month?: string | null,
): Promise<MonthlyReportResponse> {
  return request<MonthlyReportResponse>(
    `/establishments/${establishmentId}/reports/monthly`,
    month ? { params: { month } } : {},
  );
}
