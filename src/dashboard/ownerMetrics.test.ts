import { describe, expect, it } from 'vitest';
import type { Booking } from '../api/venue';
import {
  addIncome,
  monthPrefixShift,
  periodTotals,
  trendLabel,
  trendPercent,
} from './ownerMetrics';

function booking(patch: Partial<Booking> = {}): Booking {
  return {
    id: 'b1',
    publicCode: 'GS-001',
    establishmentId: 'e1',
    spaceId: 's1',
    playerId: 'p1',
    createdByUserId: 'u1',
    startsAt: '2026-12-10T15:00:00.000Z',
    endsAt: '2026-12-10T16:00:00.000Z',
    status: 'confirmed',
    paymentMethod: 'card',
    totalMinor: '150000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...patch,
  };
}

describe('periodTotals', () => {
  it('cuenta reservas e ingresos del mes local de la sede', () => {
    const rows = [
      booking({ id: 'a', totalMinor: '150000' }),
      booking({ id: 'b', totalMinor: '50000', status: 'checked_in' }),
      booking({ id: 'c', totalMinor: '90000', status: 'pending_payment' }),
      booking({ id: 'd', totalMinor: '70000', status: 'cancelled' }),
    ];

    const totals = periodTotals(rows, 'America/Bogota', '2026-12');

    expect(totals.reservations).toBe(4);
    expect(totals.incomeByCurrency.COP).toBe(200000n);
  });

  it('no mezcla reservas de otro mes ni de otra zona horaria', () => {
    const rows = [
      // 1 de enero 00:30 UTC = 31 de diciembre 19:30 en Bogotá.
      booking({ id: 'ny', startsAt: '2027-01-01T00:30:00.000Z' }),
      booking({ id: 'dec', startsAt: '2026-12-20T15:00:00.000Z' }),
    ];

    const bogota = periodTotals(rows, 'America/Bogota', '2026-12');
    const utc = periodTotals(rows, 'UTC', '2026-12');

    expect(bogota.reservations).toBe(2);
    expect(utc.reservations).toBe(1);
  });

  it('separa ingresos por moneda', () => {
    const rows = [
      booking({ id: 'cop', totalMinor: '100000', currency: 'COP' }),
      booking({ id: 'usd', totalMinor: '2500', currency: 'USD' }),
    ];

    const totals = periodTotals(rows, 'America/Bogota', '2026-12');

    expect(totals.incomeByCurrency).toEqual({ COP: 100000n, USD: 2500n });
  });

  it('usa COP cuando la reserva no trae moneda', () => {
    const rows = [booking({ currency: '' })];

    expect(periodTotals(rows, 'America/Bogota', '2026-12').incomeByCurrency.COP).toBe(150000n);
  });
});

describe('addIncome', () => {
  it('acumula varias sedes en el mismo mapa', () => {
    const target: Record<string, bigint> = { COP: 1000n };

    addIncome(target, { COP: 250n, USD: 10n });

    expect(target).toEqual({ COP: 1250n, USD: 10n });
  });
});

describe('monthPrefixShift', () => {
  it('retrocede al mes anterior, incluso cruzando el año', () => {
    expect(monthPrefixShift('2026-12', -1)).toBe('2026-11');
    expect(monthPrefixShift('2026-01', -1)).toBe('2025-12');
    expect(monthPrefixShift('2026-03', -2)).toBe('2026-01');
  });

  it('avanza de diciembre a enero del año siguiente', () => {
    expect(monthPrefixShift('2026-12', 1)).toBe('2027-01');
  });
});

describe('trendPercent', () => {
  it('calcula la variación redondeada', () => {
    expect(trendPercent(115, 100)).toBe(15);
    expect(trendPercent(92, 100)).toBe(-8);
    expect(trendPercent(100n, 100n)).toBe(0);
  });

  it('sin base anterior no inventa una tendencia', () => {
    expect(trendPercent(10, 0)).toBeNull();
    expect(trendPercent(0, 0)).toBeNull();
    expect(trendPercent(Number.NaN, 10)).toBeNull();
  });
});

describe('trendLabel', () => {
  it('describe subida, bajada y empate', () => {
    expect(trendLabel(15)).toBe('Subió 15% frente al mes anterior');
    expect(trendLabel(-8)).toBe('Bajó 8% frente al mes anterior');
    expect(trendLabel(0)).toBe('Sin cambios frente al mes anterior');
  });
});
