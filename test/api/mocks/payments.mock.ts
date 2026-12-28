export const recaudoPayload = {
  from: '2026-11-01',
  to: '2026-11-28',
  timezone: 'America/Bogota',
  currency: 'COP',
  totalsByPaymentMethod: {
    cash: { count: 2, totalMinor: '50000' },
    transfer: { count: 1, totalMinor: '25000' },
    card: { count: 0, totalMinor: '0' },
  },
  cancelledInRange: { count: 0, totalMinor: '0' },
  nextCursor: null,
  hasMore: false,
  movements: [
    {
      bookingId: 'b1',
      publicCode: 'BK1',
      espacio: { id: 's1', name: 'Cancha' },
      jugador: { id: 'u1', displayName: 'Ana' },
      startsAt: '2026-11-10T15:00:00.000Z',
      endsAt: '2026-11-10T16:00:00.000Z',
      status: 'confirmed' as const,
      paymentMethod: 'cash' as const,
      totalMinor: '25000',
      discountMinor: '0',
      currency: 'COP',
      cancelledAt: null,
    },
  ],
};

export const makeHttp200RecaudoPayload = () => ({
  status: 200,
  data: recaudoPayload,
});

export const mockEstablishmentId = 'est-1';

export const makeConfirmedFetchPaymentsList = () => ({
  from: '2026-11-01',
  to: '2026-11-28',
  status: 'confirmed' as const,
  paymentMethod: 'transfer' as const,
  spaceId: 'space-1',
});

export const makeHttp200Response = () => ({
  status: 200,
  data: {
    ...recaudoPayload,
    summary: { totalBookings: 3, from: '2026-11-01', to: '2026-11-28' },
  },
});

export const makePaymentsSummaryInput = () => ({
  from: '2026-11-01',
  to: '2026-11-28',
});

export const makePaymentsRecaudoInput = () => ({
  from: '2026-11-01',
  to: '2026-11-28',
  paymentMethod: 'cash' as const,
});

export const makePermissionDeniedError = () => ({
  status: 403,
  data: { status: 403, code: 'PERMISSION_DENIED' as const, message: 'Sin permiso' },
});

export const makePaymentsRecaudoInput2 = () => ({ from: '2026-11-01', to: '2026-11-28' });

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const makeHttp200Response2 = () => ({ status: 200, data: {} });

export const makeUnauthenticatedError = () => ({
  status: 401,
  data: { status: 401, code: 'UNAUTHENTICATED' as const, message: 'no' },
});

export const makeHttp200Response3 = () => ({
  status: 200,
  data: {
    ...recaudoPayload,
    hasMore: true,
    nextCursor: null,
    movements: recaudoPayload.movements,
  },
});

export const makeHttp200Response4 = () => ({
  status: 200,
  data: {
    ...recaudoPayload,
    movements: recaudoPayload.movements,
    hasMore: false,
    nextCursor: null,
  },
});

export const mockNextCursor = 'page-2';

export const mockBookingId = 'b2';

export const makeRecaudoViewInput = () => ({
  from: '2026-11-01',
  to: '2026-11-28',
  timezone: 'UTC',
  currency: 'COP' as const,
});

export const makeList = () => ({ limit: 2 });

export const makeSummary = () => ({ from: '2026-11-01' });

export const mockBookingId2 = 'older';

export const mockStartsAt = '2026-11-10T15:00:00.000Z';

export const mockBookingId3 = 'newer';

export const mockStartsAt2 = '2026-11-12T15:00:00.000Z';
