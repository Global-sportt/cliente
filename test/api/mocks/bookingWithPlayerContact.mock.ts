export const makeHttp200Id = () => ({
  status: 200,
  data: { id: 'b1', playerPhone: '3001112233' },
});

export const mockEstablishmentId = 'est-1';

export const mockFetchBookingWithPlayerContact = 'b1';

export const makeMockGetBookingResponse = () => ({ id: 'b1' });

export const makeMockGetBookingWithPlayerContactResponse = () => ({
  id: 'b1',
  playerPhone: '+57 300 000 0000',
});

export const makeUnauthenticatedError = () => ({
  status: 401,
  data: { status: 401, code: 'UNAUTHENTICATED' as const, message: 'no' },
});

export const makePermissionDeniedError = () => ({
  status: 403,
  data: { status: 403, code: 'PERMISSION_DENIED' as const, message: 'no' },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeTimeoutError = () => ({ error: 'timeout' as const });
