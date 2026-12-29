import type { BookingNotice } from '../../../../src/api/bookingNotices';

export const notice: BookingNotice = {
  id: 'notice-1',
  kind: 'created',
  status: 'delivered',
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
  paymentMethod: 'cash',
  recipient: { role: 'staff', status: 'delivered', readAt: null },
  createdAt: '2026-12-04T19:00:00.000Z',
};

const dayCloseNotice = {
  id: 'close-1',
  date: '2026-12-12',
  establishmentId: 'est-1',
  title: 'Cierre del 2026-12-12',
  body: '12 reservas · 1 no-show · 0 canceladas · $ 450.000',
  url: '/establecimientos/est-1/cierres/2026-12-12',
  createdAt: '2026-12-13T04:05:00.000Z',
};

const booking = {
  id: 'bk-1',
  publicCode: 'BK-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
  createdByUserId: 'user-1',
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'pending_payment' as const,
  paymentMethod: 'cash' as const,
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-04T19:00:00.000Z',
  updatedAt: '2026-12-04T19:00:00.000Z',
};

export const cancelledNotice: BookingNotice = {
  ...notice,
  id: 'notice-2',
  kind: 'cancelled',
  bookingId: 'bk-2',
  recipient: {
    role: 'staff',
    status: 'delivered',
    readAt: '2026-12-12T09:00:00.000Z',
  },
};

export const otherCancelledNotice: BookingNotice = {
  ...cancelledNotice,
  id: 'notice-3',
  bookingId: 'bk-3',
};

export const makeCases = () => (['/panel/notificaciones']);

export const mockEstablishmentId = 'est-1';

export const makePendingPaymentBookings = () => ([{ id: 'bk-1', status: 'pending_payment' as const }]);

export const makeHttp200Items = () => ({ status: 200, data: { items: [dayCloseNotice] } });

export const makeHttp200NoticeId = () => ({
  status: 200,
  data: { noticeId: 'notice-1', readAt: '2026-12-13T10:05:00.000Z' },
});

export const makeHttp200Response = () => ({ status: 200, data: [notice] });

export const makeHttp200Booking = () => ({ status: 200, data: booking });

export const makeHttp200Response2 = () => ({
  status: 200,
  data: [
    {
      ...notice,
      recipient: {
        ...notice.recipient,
        readAt: '2026-12-12T09:00:00.000Z',
      },
    },
  ],
});

export const makeCancelledBookings = () => ([{ id: 'bk-1', status: 'cancelled' as const }]);

export const makeDeliveredCancelled = () => ({
  ...notice,
  id: 'notice-2',
  kind: 'cancelled' as const,
  status: 'delivered' as const,
});

export const makeHttp200Response3 = () => ({ status: 200, data: [] });

export const makeHttp200Items2 = () => ({ status: 200, data: { items: [] } });

export const makeBadRequestError = () => ({
    status: 400,
    data: { status: 400, code: 'BAD_REQUEST' as const, message: 'No disponible' },
  });

export const mockEstablishmentId2 = 'est-2';

export const makeBadRequestError2 = () => ({
  status: 400,
  data: {
    status: 400,
    code: 'BAD_REQUEST' as const,
    message: 'Los cierres no están disponibles',
  },
});

export const makeForbiddenError = () => ({ status: 403, data: { code: 'FORBIDDEN' as const } });

export const makeGetQueryData = () => (['booking-notices', 'est-1']);

export const makeGetQueryData2 = () => ([
  'booking-notices',
  'est-1',
]);

export const mockConfirmed = '2026-12-13T10:05:00.000Z';

export const makeHttp200User = () => ({
  status: 200,
  data: { user: { id: 'user-1' }, accessToken: 'tok-1' },
});

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'ana@test.com';

export const mockPassword = 'secreta';
