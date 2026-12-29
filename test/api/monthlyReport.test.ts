/** @vitest-environment jsdom */
import {
  mockMonth,
  makePeriod,
  makeSummary,
  makeConfirmedBookings,
  mockEstablishmentId,
  makeReportForbiddenError,
} from './mocks/monthlyReport.mock';
import { afterEach, describe, expect, it } from 'vitest';
import { installTransport } from './mocks/testTransport.mock';
import { fetchMonthlyReport, monthlyReportKeys } from '../../src/api/monthlyReport';
import type { MonthlyReportResponse } from '../../src/api/monthlyReport';

/**
 * Fixture con la forma exacta que documenta la API para
 * `GET /establishments/:id/reports/monthly` (misma que verifica
 * `reports.service.spec.ts` en el repo de la API).
 */
export function monthlyReportFixture(
  overrides: Partial<MonthlyReportResponse> = {},
): MonthlyReportResponse {
  return {
    month: mockMonth,
    period: makePeriod(),
    summary: makeSummary(),
    bookings: makeConfirmedBookings(),
    ...overrides,
  };
}

let transport: ReturnType<typeof installTransport> | null = null;

afterEach(() => {
  transport?.restore();
  transport = null;
});

describe('fetchMonthlyReport', () => {
  it('pide el mes local de la sede al endpoint real del resumen', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: monthlyReportFixture(),
    }));

    const report = await fetchMonthlyReport(mockEstablishmentId, mockMonth);

    expect(transport.requests).toHaveLength(1);
    const request = transport.requests[0]!;
    expect(request.url).toBe('/establishments/est-1/reports/monthly');
    expect(request.params).toEqual({ month: '2026-12' });
    expect(report.summary.nonCancelled.byPaymentMethod.card.amountMinor).toBe('50000');
    expect(report.bookings[0]!.customer.displayName).toBe('Ana Cliente');
  });

  it('sin mes deja que la API resuelva el mes actual de la sede', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: monthlyReportFixture(),
    }));

    await fetchMonthlyReport(mockEstablishmentId, null);

    expect(transport.requests[0]!.url).toBe('/establishments/est-1/reports/monthly');
    expect(transport.requests[0]!.params).toBeUndefined();
  });

  it('propaga el 403 cuando la sede no es del dueño', async () => {
    transport = installTransport(() => (makeReportForbiddenError()));

    await expect(fetchMonthlyReport(mockEstablishmentId, mockMonth)).rejects.toThrow(
      /dueño de la sede/,
    );
  });

  it('usa una clave de caché distinta por sede y mes', () => {
    expect(monthlyReportKeys.monthly(mockEstablishmentId, mockMonth)).not.toEqual(
      monthlyReportKeys.monthly('est-2', '2026-12'),
    );
    expect(monthlyReportKeys.monthly(mockEstablishmentId, mockMonth)).not.toEqual(
      monthlyReportKeys.monthly('est-1', '2026-11'),
    );
  });
});
