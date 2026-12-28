export const makeHttp201BookingId = () => ({
  status: 201,
  data: {
    bookingId: 'b1',
    publicCode: 'BK-1',
    sentAt: '2026-12-01T12:00:00.000Z',
    nextAllowedAt: '2026-12-01T16:00:00.000Z',
  },
});

export const mockSendBookingPaymentReminder = 'est-1';

export const makeSendBookingPaymentReminder = () => ({ message: '  Hola cobro  ' });

export const makePermissionDeniedError = () => ({
  status: 403,
  data: { status: 403, code: 'PERMISSION_DENIED' as const, message: 'Sin permiso' },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const sampleData = {
  b1Id: 'b1',
} as const;
