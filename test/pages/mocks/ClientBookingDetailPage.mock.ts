import type { Booking } from '../../../src/api/bookings';

export const BOOKING_ID = '11111111-1111-4111-8111-111111111111';

export const booking: Booking = {
  id: BOOKING_ID,
  publicCode: 'BK-1',
  establishmentId: 'e-1',
  spaceId: 's-1',
  playerId: 'p-1',
  createdByUserId: 'p-1',
  startsAt: '2026-12-20T14:00:00.000Z',
  endsAt: '2026-12-20T15:00:00.000Z',
  status: 'confirmed',
  paymentMethod: 'cash',
  totalMinor: '25000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-13T17:00:00.000Z',
  updatedAt: '2026-12-13T18:00:00.000Z',
  establishment: { id: 'e-1', name: 'Sede Norte', timezone: 'America/Bogota' },
  space: { id: 's-1', name: 'Cancha 1' },
  paymentStatus: 'pending',
};

export const makeCancelledCurrent = () => ({ ...booking, status: 'cancelled' as const });
