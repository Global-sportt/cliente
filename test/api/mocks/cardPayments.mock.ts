export const makePendingStatus = () => ({
  status: 201,
  data: { paymentId: 'p1', status: 'pending' as const },
});

export const mockEstablishmentId = 'est-1';

export const mockBookingId = 'bk-1';

export const mockBookingId2 = 'bk-2';

export const makeStartTenantCardPayment = () => ({ cardOrigin: 'international' as const });

export const mockBookingId3 = 'bk-3';

export const makeStartMyCardPayment = () => ({ cardOrigin: 'national' as const });

export const makePermissionDeniedError = () => ({
  status: 403,
  data: { status: 403, code: 'PERMISSION_DENIED' as const, message: 'sin permiso' },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeTimeoutError = () => ({ error: 'timeout' as const });
