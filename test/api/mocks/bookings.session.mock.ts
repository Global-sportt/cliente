const page = {
  items: [
    {
      id: 'bk-1',
      publicCode: 'BK-1',
      establishmentId: 'est-1',
      spaceId: 'space-1',
      playerId: 'player-1',
      createdByUserId: 'user-1',
      startsAt: '2026-12-05T15:00:00.000Z',
      endsAt: '2026-12-05T16:00:00.000Z',
      status: 'confirmed',
      paymentMethod: 'cash',
      totalMinor: '4500000',
      currency: 'COP',
      expiresAt: null,
      createdAt: '2026-12-04T19:00:00.000Z',
      updatedAt: '2026-12-04T19:05:00.000Z',
    },
  ],
  nextCursor: null,
  hasMore: false,
};

export const makeHttp200Page = () => ({ status: 200, data: page });

export const makeRunLateSessionSwitch = () => ({ url: '/me/bookings', method: 'get' as const });

export const makeHttp200User = () => ({
  status: 200,
  data: { user: { id: 'user-1' }, accessToken: 'access-1' },
});

export const makeHttp204Response = () => ({ status: 204 });

export const makeHttp200User2 = () => ({
  status: 200,
  data: { user: { id: 'user-1' }, accessToken: 'access-2' },
});

export const makeUnauthenticatedError = () => ({
  status: 401,
  data: { code: 'UNAUTHENTICATED' as const, message: 'Sesión vencida.' },
});

export const mockEmail = 'ana@test.com';

export const mockPassword = 'secreta';

export const makeConfirmedFetchMyBookings = () => ({ status: 'confirmed' as const, limit: 5 });

export const makeRunLateSuccessSessionSwitch = () => ({ url: '/me/bookings', data: page });

export const makeRunLateSuccessSessionSwitch2 = () => ({ switchSession: false });
