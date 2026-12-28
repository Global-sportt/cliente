import type { Booking } from '../../../src/api/venue';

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

export const makeCheckedInRows = () => ([
  booking({ id: 'a', totalMinor: '150000' }),
  booking({ id: 'b', totalMinor: '50000', status: 'checked_in' as const }),
  booking({ id: 'c', totalMinor: '90000', status: 'pending_payment' as const }),
  booking({ id: 'd', totalMinor: '70000', status: 'cancelled' as const }),
]);

export const mockPeriodTotals = '2026-12';

export const makeRows = () => ([
  // 1 de enero 00:30 UTC = 31 de diciembre 19:30 en Bogotá.
  booking({ id: 'ny', startsAt: '2027-01-01T00:30:00.000Z' }),
  booking({ id: 'dec', startsAt: '2026-12-20T15:00:00.000Z' }),
]);

export const makeRows2 = () => ([
  booking({ id: 'cop', totalMinor: '100000', currency: 'COP' as const }),
  booking({ id: 'usd', totalMinor: '2500', currency: 'USD' as const }),
]);

export const makeRows3 = () => ([booking({ currency: '' })]);

export const makeTarget = () => ({ COP: 1000n });

export const makeAddIncome = () => ({ COP: 250n, USD: 10n });

export const mockMonthPrefixShift = '2026-01';

export const mockMonthPrefixShift2 = '2026-03';

export const sampleData = {
  americaBogota: 'America/Bogota',
  currencyUTC: 'UTC',
  monthPrefixShiftValue: 1,
  trendPercentValue: 115,
  trendPercentValue2: 100,
  trendPercentValue3: 92,
  trendPercentValue4: 10,
  zero: 0,
  trendLabelValue: 15,
} as const;
