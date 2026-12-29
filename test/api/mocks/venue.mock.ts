export const sampleBooking = (): import('../../../src/api/venue').Booking => ({
  id: 'bk-remote',
  publicCode: 'GS-R',
  establishmentId: 'est-1',
  spaceId: 's1',
  playerId: 'p1',
  createdByUserId: 'p1',
  startsAt: '2026-01-01T10:00:00.000Z',
  endsAt: '2026-01-01T11:00:00.000Z',
  status: 'pending_payment',
  paymentMethod: 'card',
  totalMinor: '1',
  currency: 'COP',
  expiresAt: null,
  createdAt: '',
  updatedAt: '',
});

export const makeRequestResponse = () => ({ items: [], nextCursor: null, hasMore: false });

export const mockEstablishmentId = 'est-1';

export const makeTenantBookingsInput = () => ({ playerId: 'p1' });

export const makeMockOnly = () => ([{ ...sampleBooking(), id: 'bk-mock' }]);

export const makePendingPaymentMockTenantBookingsResponse = () => ([
  {
    ...sampleBooking(),
    id: 'pending',
    status: 'pending_payment' as const,
    startsAt: '2026-03-01T15:00:00.000Z',
    endsAt: '2026-03-01T16:00:00.000Z',
  },
  {
    ...sampleBooking(),
    id: 'confirmed',
    status: 'confirmed' as const,
    startsAt: '2026-03-01T16:00:00.000Z',
    endsAt: '2026-03-01T17:00:00.000Z',
  },
  {
    ...sampleBooking(),
    id: 'bogota-feb',
    status: 'confirmed' as const,
    startsAt: '2026-03-01T02:00:00.000Z',
    endsAt: '2026-03-01T03:00:00.000Z',
  },
]);

export const makeConfirmedFetchTenantBookings = () => ({ status: 'confirmed' as const });

export const makeTenantBookingsInput2 = () => ({ date: '2026-03-01' });

export const mockFetchTenantBookings = 'America/Bogota';

export const makeTenantBookingInput = () => ({
  spaceId: 's1',
  playerId: 'p1',
  paymentMethod: 'cash' as const,
  startsAt: 'a',
  endsAt: 'b',
});

export const mockIdemId = 'idem-1';

export const mockBookingId = 'bk-1';

export const mockUpdateBookingStatus = 'confirmed';

export const mockIdemId2 = 'idem-2';

export const mockUpdateBookingStatus2 = 'cancelled';

export const mockFetchAgenda = '2026-01-01';

export const mockFetchDayCloses = '2026-01-31';

export const sampleData = {
  fetchCustomersValue: 25,
} as const;
