import type { ChatBookingContext } from '../../../../src/api/chat';

export const TIME_ZONE = 'America/Bogota';

export const CONTEXT: ChatBookingContext = {
  bookingId: 'bk-1',
  publicCode: 'R-77',
  space: { id: 'sp-1', name: 'Cancha Norte' },
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'confirmed',
  paymentMethod: 'transfer',
  paymentStatus: 'paid',
  totalMinor: '9000000',
  currency: 'COP',
};

export const makeSpace = () => ({ id: 'sp-2', name: '' });

export const sampleData = {
  totalMinor: '',
} as const;
