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

export const mockEstablishmentId = "est-1";

export const makeConfirmedStatus = () => ({ status: 200, data: { ...booking, status: 'confirmed' as const } });

export const makeCancelledStatus = () => ({ status: 200, data: { ...booking, status: 'cancelled' as const } });

export const makeHttp200Booking = () => ({ status: 200, data: booking });

export const makeCancelledStatus2 = () => ({
  status: 200,
  data: { ...booking, status: 'cancelled' as const },
});
