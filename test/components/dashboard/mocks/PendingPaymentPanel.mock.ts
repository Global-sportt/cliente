import type { Booking } from '../../../../src/api/venue';
import type { BookingView } from '../../../../src/dashboard/bookingView';

export const raw: Booking = {
  id: 'bk-1',
  publicCode: 'R-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: '1000123456',
  createdByUserId: 'user-1',
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'pending_payment',
  paymentMethod: 'card',
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
};

export const view: BookingView = {
  id: 'bk-1',
  publicCode: 'R-1',
  court: 'Cancha Norte',
  when: '5 dic, 10:00',
  schedule: 'Viernes, 5 de diciembre, 10:00',
  priceLabel: '$ 45.000',
  client: 'Ana Pérez',
  administrator: null,
  status: 'pending_payment',
  statusLabel: 'Pendiente de pago',
  sport: 'padel',
};

export const makeMap = (): Array<[string, typeof raw]> => ([['bk-1', raw]]);

export const makeSet = () => (['bk-1']);

export const mockBookingId = 'bk-1';

export const makePanelInput = () => ({ results: [], cedula: '10001' });

export const makeCedulaDelJugadorInput = () => ({
  target: { value: '10a0b0c1' },
});
