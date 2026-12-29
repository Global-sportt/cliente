export const makeResolvePlayerPhone = () => ({ playerId: 'user-a' });

export const makeResolvePlayerPhone2 = () => ([
  {
    id: 'user-a',
    displayName: 'Ana',
    email: 'a@test.com',
    phone: '3001234567',
    bookingsCount: 1,
    lastBookingAt: '2026-01-01T00:00:00.000Z',
  },
]);

export const makeResolvePlayerPhone3 = () => ({ playerId: 'user-x' });

export const makeResolvePlayerPhone4 = () => ([
  {
    id: 'user-a',
    displayName: null,
    email: 'a@test.com',
    phone: '   ',
    bookingsCount: 1,
    lastBookingAt: '2026-01-01T00:00:00.000Z',
  },
]);
