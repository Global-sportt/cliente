import {
  sampleData,
  makeCheckedInRows,
  mockPeriodTotals,
  makeRows,
  makeRows2,
  makeRows3,
  makeTarget,
  makeAddIncome,
  mockMonthPrefixShift,
  mockMonthPrefixShift2,
} from './mocks/ownerMetrics.mock';
import { describe, expect, it } from 'vitest';

import {
  addIncome,
  monthPrefixShift,
  periodTotals,
  trendLabel,
  trendPercent,
} from '../../src/dashboard/ownerMetrics';

describe('periodTotals', () => {
  it('cuenta reservas e ingresos del mes local de la sede', () => {
    const rows = makeCheckedInRows();

    const totals = periodTotals(rows, sampleData.americaBogota, mockPeriodTotals);

    expect(totals.reservations).toBe(4);
    expect(totals.incomeByCurrency.COP).toBe(200000n);
  });

  it('no mezcla reservas de otro mes ni de otra zona horaria', () => {
    const rows = makeRows();

    const bogota = periodTotals(rows, sampleData.americaBogota, mockPeriodTotals);
    const utc = periodTotals(rows, sampleData.currencyUTC, mockPeriodTotals);

    expect(bogota.reservations).toBe(2);
    expect(utc.reservations).toBe(1);
  });

  it('separa ingresos por moneda', () => {
    const rows = makeRows2();

    const totals = periodTotals(rows, sampleData.americaBogota, mockPeriodTotals);

    expect(totals.incomeByCurrency).toEqual({ COP: 100000n, USD: 2500n });
  });

  it('usa COP cuando la reserva no trae moneda', () => {
    const rows = makeRows3();

    expect(periodTotals(rows, sampleData.americaBogota, mockPeriodTotals).incomeByCurrency.COP).toBe(150000n);
  });
});

describe('addIncome', () => {
  it('acumula varias sedes en el mismo mapa', () => {
    const target: Record<string, bigint> = makeTarget();

    addIncome(target, makeAddIncome());

    expect(target).toEqual({ COP: 1250n, USD: 10n });
  });
});

describe('monthPrefixShift', () => {
  it('retrocede al mes anterior, incluso cruzando el año', () => {
    expect(monthPrefixShift(mockPeriodTotals, -1)).toBe('2026-11');
    expect(monthPrefixShift(mockMonthPrefixShift, -1)).toBe('2025-12');
    expect(monthPrefixShift(mockMonthPrefixShift2, -2)).toBe('2026-01');
  });

  it('avanza de diciembre a enero del año siguiente', () => {
    expect(monthPrefixShift(mockPeriodTotals, sampleData.monthPrefixShiftValue)).toBe('2027-01');
  });
});

describe('trendPercent', () => {
  it('calcula la variación redondeada', () => {
    expect(trendPercent(sampleData.trendPercentValue, sampleData.trendPercentValue2)).toBe(15);
    expect(trendPercent(sampleData.trendPercentValue3, sampleData.trendPercentValue2)).toBe(-8);
    expect(trendPercent(100n, 100n)).toBe(0);
  });

  it('sin base anterior no inventa una tendencia', () => {
    expect(trendPercent(sampleData.trendPercentValue4, sampleData.zero)).toBeNull();
    expect(trendPercent(sampleData.zero, sampleData.zero)).toBeNull();
    expect(trendPercent(Number.NaN, sampleData.trendPercentValue4)).toBeNull();
  });
});

describe('trendLabel', () => {
  it('describe subida, bajada y empate', () => {
    expect(trendLabel(sampleData.trendLabelValue)).toBe('Subió 15% frente al mes anterior');
    expect(trendLabel(-8)).toBe('Bajó 8% frente al mes anterior');
    expect(trendLabel(sampleData.zero)).toBe('Sin cambios frente al mes anterior');
  });
});
