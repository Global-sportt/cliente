export const makeId = () => ({ id: 'b1' });

export const makeRequestResponse = () => ({
  items: [{ id: 'other' }],
  nextCursor: 'page-2',
  hasMore: true,
});

export const makeMockResolvedValueOnceResponse = () => ({
  items: [{ id: 'target', publicCode: 'BK-T' }],
  nextCursor: null,
  hasMore: false,
});

export const mockFindEstablishmentBookingInList = 'est-1';

export const makeRequestResponse2 = () => ({
  items: [{ id: 'a' }],
  nextCursor: 'c2',
  hasMore: true,
});

export const makeMockResolvedValueOnceResponse2 = () => ({
  items: [{ id: 'b' }],
  nextCursor: null,
  hasMore: false,
});

export const makeRequestResponse3 = () => ({ items: [], nextCursor: null, hasMore: false });

export const makeConfirmedFetchEstablishmentBookings = () => ({
  status: 'confirmed' as const,
  date: '2026-01-01',
  limit: 8,
  cursor: 'abc',
});

export const mockUpdateBookingStatus = 'b1';

export const mockUpdateBookingStatus2 = 'cancelled';

export const makeRequestResponse4 = () => ({ items: [{ id: 'b1' }], nextCursor: 'n2', hasMore: true });

export const makeConfirmedFetchMyBookings = () => ({ status: 'confirmed' as const, limit: 5, cursor: 'c1' });

export const makeRequestResponse5 = () => ([{ id: 'b1' }]);

export const makeConfirmedList = () => ({ status: 'confirmed' as const });

export const sampleData = {
  target: 'target',
} as const;
