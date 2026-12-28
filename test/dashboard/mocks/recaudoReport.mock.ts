import type { MonthlyReportBooking, MonthlyReportResponse } from '../../../src/api/monthlyReport';

function booking(overrides: Partial<MonthlyReportBooking> = {}): MonthlyReportBooking {
  return {
    id: 'b1',
    publicCode: 'B-001',
    space: { id: 'space-1', name: 'Cancha Norte' },
    date: '2026-12-05',
    startTime: '18:00',
    endTime: '19:00',
    startsAt: '2026-12-05T23:00:00.000Z',
    endsAt: '2026-12-06T00:00:00.000Z',
    customer: { id: 'player-1', displayName: 'Ana Cliente', email: 'ana@test' },
    originalMinor: '110000',
    discountMinor: '10000',
    finalMinor: '100000',
    paymentMethod: 'cash',
    status: 'confirmed',
    currency: 'COP',
    ...overrides,
  };
}

export const summary: MonthlyReportResponse['summary'] = {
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
};

export const makeConfirmedRows = () => ([
  booking({ id: 'a', paymentMethod: 'cash' as const, status: 'confirmed' as const }),
  booking({ id: 'b', paymentMethod: 'card' as const, status: 'cancelled' as const }),
]);

export const makeCancelledFilterReportBookings = () => ({ status: 'cancelled' as const });

export const makeFilterReportBookings = () => ({ paymentMethod: 'cash' as const });

export const makeCancelledRows = () => ([
  booking({ id: '1', customer: { id: 'p1', displayName: 'Ana', email: 'a@t' }, finalMinor: '100000' }),
  booking({ id: '2', customer: { id: 'p1', displayName: 'Ana', email: 'a@t' }, finalMinor: '150000' }),
  booking({ id: '3', customer: { id: 'p2', displayName: null, email: 'b@t' }, finalMinor: '900000' }),
  booking({
    id: '4',
    customer: { id: 'p3', displayName: 'Cancelada', email: 'c@t' },
    status: 'cancelled' as const,
    finalMinor: '700000',
  }),
]);

export const makeLoyalCustomers = () => ([
  booking({ id: '1', customer: { id: 'p1', displayName: 'Ana', email: 'a@t' }, finalMinor: '100000' }),
  // Cobrada en dólares: sumarla como pesos daría un total falso.
  booking({
    id: '2',
    customer: { id: 'p1', displayName: 'Ana', email: 'a@t' },
    finalMinor: '900000',
    currency: 'USD' as const,
  }),
]);

export const makeLoyalCustomers2 = () => ([
  booking({ id: '1', customer: { id: 'p1', displayName: 'Uno', email: '1@t' }, finalMinor: '100' }),
  booking({ id: '2', customer: { id: 'p2', displayName: 'Dos', email: '2@t' }, finalMinor: '900' }),
]);

export const makeReportMovementRows = () => ([
  booking({ id: 'vieja', startsAt: '2026-12-01T15:00:00.000Z', date: '2026-12-01', startTime: '10:00', endTime: '11:00' }),
  booking({ id: 'nueva', startsAt: '2026-12-09T15:00:00.000Z', date: '2026-12-09', startTime: '10:00', endTime: '11:00' }),
]);

export const makeCustomerLabel = () => ({ displayName: '  ', email: 'sin-nombre@test' });

export const sampleData = {
  currencyCOP: 'COP',
  noEsNumero: 'no-es-numero',
} as const;
