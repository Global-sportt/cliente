/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { installTransport } from './testTransport';
import { fetchMonthlyReport, monthlyReportKeys } from './monthlyReport';
import type { MonthlyReportResponse } from './monthlyReport';

/**
 * Fixture con la forma exacta que documenta la API para
 * `GET /establishments/:id/reports/monthly` (misma que verifica
 * `reports.service.spec.ts` en el repo de la API).
 */
export function monthlyReportFixture(
  overrides: Partial<MonthlyReportResponse> = {},
): MonthlyReportResponse {
  return {
    month: '2026-12',
    period: {
      from: '2026-12-01',
      to: '2026-12-31',
      timezone: 'America/Bogota',
      currency: 'COP',
    },
    summary: {
      nonCancelled: {
        count: 3,
        amountMinor: '120000',
        byPaymentMethod: {
          cash: { count: 1, amountMinor: '30000' },
          transfer: { count: 1, amountMinor: '40000' },
          card: { count: 1, amountMinor: '50000' },
        },
      },
      cancelled: {
        count: 2,
        amountMinor: '35000',
        byPaymentMethod: {
          cash: { count: 1, amountMinor: '25000' },
          transfer: { count: 0, amountMinor: '0' },
          card: { count: 1, amountMinor: '10000' },
        },
      },
    },
    bookings: [
      {
        id: 'b1',
        publicCode: 'B-001',
        space: { id: 'space-1', name: 'Cancha Norte' },
        date: '2026-12-05',
        startTime: '18:00',
        endTime: '19:00',
        startsAt: '2026-12-05T23:00:00.000Z',
        endsAt: '2026-12-06T00:00:00.000Z',
        customer: {
          id: 'player-1',
          displayName: 'Ana Cliente',
          email: 'ana@example.test',
        },
        originalMinor: '30000',
        discountMinor: '0',
        finalMinor: '30000',
        paymentMethod: 'cash',
        status: 'confirmed',
        currency: 'COP',
      },
    ],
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

    const report = await fetchMonthlyReport('est-1', '2026-12');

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

    await fetchMonthlyReport('est-1', null);

    expect(transport.requests[0]!.url).toBe('/establishments/est-1/reports/monthly');
    expect(transport.requests[0]!.params).toBeUndefined();
  });

  it('propaga el 403 cuando la sede no es del dueño', async () => {
    transport = installTransport(() => ({
      status: 403,
      data: {
        status: 403,
        code: 'REPORT_FORBIDDEN',
        message: 'El resumen mensual está disponible solo para el dueño de la sede.',
      },
    }));

    await expect(fetchMonthlyReport('est-1', '2026-12')).rejects.toThrow(
      /dueño de la sede/,
    );
  });

  it('usa una clave de caché distinta por sede y mes', () => {
    expect(monthlyReportKeys.monthly('est-1', '2026-12')).not.toEqual(
      monthlyReportKeys.monthly('est-2', '2026-12'),
    );
    expect(monthlyReportKeys.monthly('est-1', '2026-12')).not.toEqual(
      monthlyReportKeys.monthly('est-1', '2026-11'),
    );
  });
});
