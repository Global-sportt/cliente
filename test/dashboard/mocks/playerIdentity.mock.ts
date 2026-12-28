export const makeCustomers = () => ([
  {
    id: 'player-real',
    displayName: 'Ana',
    email: 'a@test.com',
    phone: null,
    nationalId: '1234567890',
    bookingsCount: 1,
    lastBookingAt: '2026-01-01T00:00:00.000Z',
  },
]);

export const mockNormalizeNationalId = '1.234.567';

export const sampleData = {
  cachedId: 'cached-id',
  registerPlayerNationalIdInput: '999888777',
  resolvePlayerIdByNationalIdInput: '1234567890',
  playerOtraSede: 'player-otra-sede',
} as const;
