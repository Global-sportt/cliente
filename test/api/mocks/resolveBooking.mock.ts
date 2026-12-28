export const booking = { id: 'b1', status: 'pending_payment' };

export const makeHttp200Booking = () => ({ status: 200, data: booking });

export const makeHttp200Items = () => ({
  status: 200,
  data: { items: [booking], nextCursor: null, hasMore: false },
});

export const makeNotFoundError = () => ({ status: 404, data: { status: 404, code: 'NOT_FOUND' as const, message: 'nf' } });

export const mockResolveEstablishmentBooking = 'est-1';

export const makeHttp200Items2 = () => ({
  status: 200,
  data: { items: [], nextCursor: null, hasMore: false },
});

export const makePermissionDeniedError = () => ({
  status: 403,
  data: { status: 403, code: 'PERMISSION_DENIED' as const, message: 'no' },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeHttp200Items3 = () => ({ status: 200, data: { items: [], nextCursor: null, hasMore: false } });

export const sampleData = {
  b1Id: 'b1',
  demoId: 'demo-id',
} as const;
