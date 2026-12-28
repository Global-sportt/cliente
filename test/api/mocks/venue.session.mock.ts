import { createTenantBooking } from '../../../src/api/venue';

const created = { id: 'bk-1', status: 'pending_payment' };

export function createBooking() {
  return createTenantBooking(
    'est-1',
    {
      spaceId: 's1',
      playerId: 'p1',
      paymentMethod: 'cash',
      startsAt: '2026-12-20T15:00:00.000Z',
      endsAt: '2026-12-20T16:00:00.000Z',
    },
    'idem-late-200',
  );
}

export const makePendingPaymentStatus = () => ({
  status: 200,
  data: { id: 'bk-1', status: 'pending_payment' as const },
});

export const mockEstablishmentId = 'est-1';

export const makeTenantBookingInput = () => ({
  spaceId: 's1',
  playerId: 'p1',
  paymentMethod: 'cash' as const,
  startsAt: '2026-12-20T15:00:00.000Z',
  endsAt: '2026-12-20T16:00:00.000Z',
});

export const mockCreateTenantBooking = 'idem-late';

export const makeRunLateSessionSwitch = () => ({ url: '/establishments/est-1/bookings', method: 'post' as const });

export const makeRunLateSuccessSessionSwitch = () => ({ url: '/establishments/est-1/bookings', method: 'post' as const, data: created });

export const makeRunLateSuccessSessionSwitch2 = () => ({ switchSession: false });
