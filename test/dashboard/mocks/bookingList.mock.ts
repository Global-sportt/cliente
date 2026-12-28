import type { Booking } from '../../../src/api/venue';

function booking(id: string, overrides: Partial<Booking> = {}): Booking {
  return {
    id,
    publicCode: `BK-${id}`,
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'player-1',
    createdByUserId: 'staff-1',
    startsAt: '2026-12-01T10:00:00.000Z',
    endsAt: '2026-12-01T11:00:00.000Z',
    status: 'confirmed',
    paymentMethod: 'cash',
    totalMinor: '10000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

export const makeConfirmedDedupeBookingsById = () => ([
  booking('a', { status: 'confirmed' as const }),
  booking('a', { status: 'cancelled' as const }),
  booking('b'),
]);

export const makeUpsertBookings = () => ([booking('a'), booking('b')]);

export const makeUpsertBookings2 = () => ([booking('b', { paymentMethod: 'card' as const }), booking('c')]);

export const makePendingPaymentFindPlayerPendingBooking = () => ([booking('1', { status: 'pending_payment' as const, playerId: 'p1' }), booking('2')]);

export const makeFindPlayerPendingBooking = () => ([booking('2')]);

export const makeCancelledBookingsForOperationsPanel = () => ([
  booking('1'),
  booking('2', { status: 'cancelled' as const }),
]);

export const makeRemoveBookingById = () => ([booking('1'), booking('2')]);

export const sampleData = {
  p1Id: 'p1',
  removeBookingByIdInput: '1',
} as const;
