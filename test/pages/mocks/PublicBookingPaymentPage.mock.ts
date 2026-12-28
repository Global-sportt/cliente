export const BOOKING_ID = '7d0a4b5e-0f39-4a7c-9b6e-4c1e2f3a5b6c';

function booking(overrides: Record<string, unknown> = {}) {
  return {
    id: BOOKING_ID,
    publicCode: 'BK-123',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'user-1',
    createdByUserId: 'user-1',
    startsAt: '2026-12-20T15:00:00.000Z',
    endsAt: '2026-12-20T16:00:00.000Z',
    status: 'pending_payment',
    paymentMethod: 'transfer',
    totalMinor: '9000000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

export const makePendingPaymentStatus = () => ({
  status: 200,
  data: {
    bookingId: BOOKING_ID,
    publicCode: 'BK-123',
    paymentMethod: 'transfer' as const,
    status: 'pending_payment' as const,
    totalMinor: '9000000',
    currency: 'COP' as const,
    expiresAt: null,
    transferKey: 'LLAVE-REAL-9',
  },
});

export const makeHttp200Booking = () => ({ status: 200, data: booking() });

export const makeHttp200Id = () => ({ status: 200, data: { id: 'est-1', name: 'Sede', timezone: 'America/Bogota' } });

export const makeHttp200Booking2 = () => ({ status: 200, data: booking({ paymentMethod: 'cash' as const }) });

export const makeHttp200Booking3 = () => ({ status: 200, data: booking({ paymentMethod: 'card' as const }) });
