import type { Booking, PaginatedBookings } from '../../../src/api/bookings';

export function booking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'b1',
    publicCode: 'ABC123',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'player-1',
    createdByUserId: 'player-1',
    startsAt: '2026-12-20T15:00:00.000Z',
    endsAt: '2026-12-20T16:00:00.000Z',
    status: 'pending_payment',
    paymentMethod: 'card',
    totalMinor: '120000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-13T12:00:00.000Z',
    updatedAt: '2026-12-13T12:00:00.000Z',
    ...overrides,
  };
}

export function page(
  items: Booking[],
  overrides: Partial<PaginatedBookings> = {},
): PaginatedBookings {
  return { items, nextCursor: null, hasMore: false, ...overrides };
}

export const mockIsPayablePendingBooking = 'est-1';

export const mockIsPayablePendingBooking2 = 'est-2';

export const makeConfirmedBooking = () => ({ status: 'confirmed' as const });

export const makeBooking = () => ({ paymentMethod: 'transfer' as const });

export const makePage = () => ([
  booking({ id: 'otra-sede', establishmentId: 'est-9' }),
  booking({ id: 'transferencia', paymentMethod: 'transfer' as const }),
  booking({ id: 'buscada' }),
]);

export const makePage2 = () => ([booking({ establishmentId: 'est-2' })]);

export const mockEstablishmentId = 'est-9';

export const makePage3 = () => ({
  nextCursor: 'mismo',
  hasMore: true,
});

export const makeStatusCases = () => ([401, 403, 404]);

export const mockCode = 'ERROR';

export const makeErrorError = () => ({
  status: 500,
  code: 'ERROR' as const,
  message: 'caído',
});

export const sampleData = {
  emptyText: '',
  message: 'sin acceso',
} as const;
