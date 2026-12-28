export const makeHttp201BookingId = () => ({
  status: 201,
  data: {
    bookingId: 'b1',
    publicCode: 'BK-1',
    sentAt: '2026-12-01T12:00:00.000Z',
    nextAllowedAt: '2026-12-01T16:00:00.000Z',
    sentToEmail: 'jugador@test.com',
  },
});

export const mockSendBookingPaymentLinkEmail = 'est-9';

export const makePermissionDeniedError = () => ({
  status: 403,
  data: { status: 403, code: 'PERMISSION_DENIED' as const, message: 'Sin permiso' },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const makeHttp200Response = () => ({ status: 200, data: {} });

export const makeUnauthenticatedError = () => ({
  status: 401,
  data: { status: 401, code: 'UNAUTHENTICATED' as const, message: 'no' },
});

export const sampleData = {
  b1Id: 'b1',
} as const;
