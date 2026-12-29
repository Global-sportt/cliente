import type { Booking } from '../../../src/api/bookings';

const active: Booking = {
  id: '11111111-1111-4111-8111-111111111111',
  publicCode: 'ACT-1',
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
};

const past: Booking = {
  ...active,
  id: '22222222-2222-4222-8222-222222222222',
  publicCode: 'OLD-1',
  status: 'completed',
  space: { id: 's-2', name: 'Cancha 2' },
};

export const makeHttp200Items = () => ({
  status: 200,
  data: { items: [active, past], nextCursor: null, hasMore: false },
});

export const makeThird = () => ({
  ...active,
  id: '33333333-3333-4333-8333-333333333333',
  publicCode: 'ACT-3',
  space: { id: 's-3', name: 'Cancha 3' },
});

export const makeHttp200Items2 = () => ({
    status: 200,
    data: { items: [active], nextCursor: 'cursor-2', hasMore: true },
  });
