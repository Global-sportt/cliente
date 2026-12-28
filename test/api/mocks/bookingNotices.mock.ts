export const notice = {
  id: 'notice-1',
  kind: 'created' as const,
  status: 'delivered' as const,
  attempts: 1,
  failureReason: null,
  nextAttemptAt: null,
  establishmentId: 'est-1',
  bookingId: 'bk-1',
  bookingPublicCode: 'BK-1',
  space: { id: 'space-1', name: 'Cancha 1' },
  client: { id: 'player-1', displayName: 'Ana' },
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  totalMinor: '4500000',
  currency: 'COP',
  paymentMethod: 'cash' as const,
  recipient: {
    role: 'staff' as const,
    status: 'delivered' as const,
    readAt: null,
  },
  createdAt: '2026-12-04T19:00:00.000Z',
};

export const booking = {
  id: 'bk-1',
  publicCode: 'BK-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
  createdByUserId: 'user-1',
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'confirmed' as const,
  paymentMethod: 'cash' as const,
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-04T19:00:00.000Z',
  updatedAt: '2026-12-04T19:05:00.000Z',
};

export const makeHttp200Response = () => ({ status: 200, data: [] });

export const makeHttp200Response2 = () => ({ status: 200, data: [notice] });

export const mockEstablishmentId = 'est-1';

export const makeHttp200NoticeId = () => ({
  status: 200,
  data: { noticeId: 'notice-1', readAt: '2026-12-13T10:00:00.000Z' },
});

export const mockMarkBookingNoticeRead = 'notice-1';

export const makeHttp200Booking = () => ({ status: 200, data: booking });

export const mockApproveBookingNotice = 'bk-1';

export const makeCancelledStatus = () => ({
  status: 200,
  data: { ...booking, status: 'cancelled' as const },
});

export const makeInvalidStateError = () => ({
  status: 409,
  data: {
    status: 409,
    code: 'INVALID_STATE' as const,
    message: 'La reserva cambió de estado; recarga e intenta de nuevo.',
  },
});

export const makePermissionDeniedError = () => ({
  status: 403,
  data: {
    status: 403,
    code: 'PERMISSION_DENIED' as const,
    message: 'No puedes aprobar esta reserva.',
  },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const makeHttp200User = () => ({
  status: 200,
  data: { user: { id: 'user-1' }, accessToken: 'access-1' },
});

export const makeHttp204Response = () => ({ status: 204 });

export const makeUnauthenticatedError = () => ({
  status: 401,
  data: {
    status: 401,
    code: 'UNAUTHENTICATED' as const,
    message: 'Sesión vencida',
  },
});

export const makeHttp200AccessToken = () => ({
  status: 200,
  data: {
    accessToken: 'access-2',
    refreshToken: 'refresh-2',
    user: {
      id: 'user-1',
      email: 'ana@test.com',
      displayName: 'Ana',
      emailVerified: true,
    },
  },
});

export const makeHttp200Response3 = () => ({ status: 200, data: {} });

export const mockEmail = 'ana@test.com';

export const mockPassword = 'secreta';

export const makeUnauthenticatedError2 = () => ({
  status: 401,
  data: {
    status: 401,
    code: 'UNAUTHENTICATED' as const,
    message: 'Refresh inválido',
  },
});

export const makeCsrfTokenInvalidError = () => ({
  status: 403,
  data: {
    status: 403,
    code: 'CSRF_TOKEN_INVALID' as const,
    message: 'CSRF inválido',
  },
});

export const makeCancelledStatus2 = () => ({ status: 200, data: { ...booking, status: 'cancelled' as const } });

export const makeHttp200CsrfToken = () => ({ status: 200, data: { csrfToken: 'csrf-2' } });

export const makeRunLateSessionSwitch = () => ({ url: '/establishments/est-1/booking-notices/notice-1/read', method: 'post' as const });

export const makeRunLateSessionSwitch2 = () => ({ url: '/establishments/est-1/booking-notices', method: 'get' as const });

export const makeHttp200User2 = () => ({
  status: 200,
  data: { user: { id: 'user-1' }, accessToken: 'access-2' },
});

export const makeUnauthenticatedError3 = () => ({
  status: 401,
  data: { code: 'UNAUTHENTICATED' as const, message: 'Sesión vencida.' },
});

export const sampleData = {
  fetchBookingNoticesValue: 25,
} as const;
