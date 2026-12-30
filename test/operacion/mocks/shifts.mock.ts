import type { Shift, ShiftClose } from '../../../src/api/shifts';
import type { EstablishmentMembership } from '../../../src/api/venue';

export const TZ = 'America/Bogota';

export function close(overrides: Partial<ShiftClose> = {}): ShiftClose {
  return {
    id: 'close-1',
    closedAt: '2026-12-05T23:00:00.000Z',
    closedByUserId: 'user-dora',
    responsibleUserId: 'user-ana',
    reopenedAt: null,
    reopenedByUserId: null,
    bookingsCount: 3,
    noShowCount: 1,
    cancelledCount: 2,
    totalMinor: '7500000',
    adjustmentsTotalMinor: '-500000',
    currency: 'COP',
    paymentTotals: [
      { paymentMethod: 'cash', bookingsCount: 2, totalMinor: '5000000' },
      { paymentMethod: 'transfer', bookingsCount: 1, totalMinor: '2500000' },
    ],
    adjustments: [
      { paymentMethod: 'cash', amountMinor: '-500000', reason: 'Devolución' },
    ],
    ...overrides,
  };
}

export function shift(overrides: Partial<Shift> = {}): Shift {
  return {
    id: 'shift-1',
    establishmentId: 'est-1',
    date: '2026-12-05',
    startsAt: '2026-12-05T15:00:00.000Z',
    endsAt: '2026-12-05T19:00:00.000Z',
    status: 'open',
    responsibleUserId: 'user-ana',
    openedAt: '2026-12-04T12:00:00.000Z',
    openedByUserId: 'user-dora',
    closedAt: null,
    closedByUserId: null,
    closes: [],
    ...overrides,
  };
}

function member(userId: string, name: string | null): EstablishmentMembership {
  return {
    id: `membership-${userId}`,
    userId,
    establishmentId: 'est-1',
    status: 'active',
    user: { email: `${userId}@sede.test`, displayName: name },
    groups: [{ slug: 'staff', name: 'staff' }],
  };
}

export const makeClosedShift = () => ({ status: 'closed' as const, closes: [close()] });

export const makeOpenShift = () => ({
  status: 'open' as const,
  closes: [close({ reopenedAt: '2026-12-06T10:00:00.000Z' })],
});

export const makeClose = () => ({ id: 'viejo', closedAt: '2026-12-05T20:00:00.000Z' });

export const makeClose2 = () => ({ id: 'nuevo', closedAt: '2026-12-05T23:00:00.000Z' });

export const makeShifts = () => ([
  shift({ id: 'b', startsAt: '2026-12-05T18:00:00.000Z' }),
  shift({ id: 'a', startsAt: '2026-12-05T15:00:00.000Z' }),
  shift({
    id: 'otro-dia',
    date: '2026-12-04',
    startsAt: '2026-12-04T15:00:00.000Z',
  }),
]);

export const mockShiftsForDate = '2026-12-05';

export const makeMemberships = () => ([member('user-ana', 'Ana Dueña'), member('user-leo', null)]);

export const makeClose3 = () => ({
  openingCashMinor: '0',
  cashSalesMinor: '5000000',
  withdrawalsTotalMinor: '1000000',
  shiftTotalMinor: '7500000',
  profitMinor: '7500000',
  expectedCashMinor: '3500000',
  countedCashMinor: '3000000',
  cashDifferenceMinor: '-500000',
});

export const makeShift = () => ({ expectedCashMinor: '200000', profitMinor: '0' });

export const makeWithdrawalTaker = () => ({ withdrawnByName: 'Caja', withdrawnByUserId: null });

export const makeShifts2 = () => ([
  shift({
    id: 'a',
    closes: [close({ id: 'a-1', closedAt: '2026-12-05T20:00:00.000Z' })],
  }),
  shift({
    id: 'b',
    closes: [close({ id: 'b-1', closedAt: '2026-12-05T23:00:00.000Z' })],
  }),
]);

export const makeShifts3 = () => ([
  shift({
    id: 'manana',
    startsAt: '2026-12-05T13:00:00.000Z',
    endsAt: '2026-12-05T17:00:00.000Z',
  }),
  shift({
    id: 'tarde',
    startsAt: '2026-12-05T18:00:00.000Z',
    endsAt: '2026-12-05T22:00:00.000Z',
  }),
]);

export const makeFilterShiftsByInterval = () => ({ from: '09:00', to: '11:00' });

export const makeFilterShiftsByInterval2 = () => ({ from: '14:00', to: '15:00' });

export const makeParseShiftTime = () => ({ allowEndOfDay: true });

export const sampleData = {
  userAna: 'user-ana',
  userLeo: 'user-leo',
  userFuera: 'user-fuera',
  time: '08:00',
  time2: '24:00',
  time3: '7:00',
  time4: '12:00',
  emptyText: '',
  amountWithPoint: '50.000',
  zeroAmount: '0',
  amountWithComma: '10,5',
  negativeAmount: '-1',
  diez: 'diez',
} as const;

export const exactCashCounts = [
  { input: '9.007.199.254.740.992', expected: '9007199254740992' },
  { input: '9.223.372.036.854.775.807', expected: '9223372036854775807' },
  { input: '9.223.372.036.854.775.808', expected: null },
  { input: '10,5', expected: null },
];
