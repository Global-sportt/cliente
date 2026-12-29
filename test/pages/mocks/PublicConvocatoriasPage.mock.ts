import type { Booking } from '../../../src/api/bookings';
import type { Call } from '../../../src/api/calls';

export const booking: Booking = {
  id: 'booking-1',
  publicCode: 'R-100',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
  createdByUserId: 'player-1',
  startsAt: '2030-01-01T15:00:00.000Z',
  endsAt: '2030-01-01T16:00:00.000Z',
  status: 'confirmed',
  paymentMethod: 'card',
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
};

export function call(overrides: Partial<Call> = {}): Call {
  return {
    id: 'call-1',
    establishmentId: 'est-1',
    description: 'Convocatoria de otra persona',
    slots: 2,
    status: 'open',
    joinedCount: 0,
    remainingSlots: 2,
    createdAt: '2026-12-10T10:00:00.000Z',
    joinedByMe: false,
    organizedByMe: false,
    ...overrides,
  };
}

export const mockId = 'call-new';

export const makeDescripcionInput = () => ({
  target: { value: 'Busco dos jugadores para completar el equipo.' },
});

export const makeCuposInput = () => ({ target: { value: '3' } });

export const makeCallFullError = () => ({ status: 409, code: 'CALL_FULL' as const, message: 'x' });

export const makeCalls = () => ([
  call({
    id: 'call-full',
    description: 'Convocatoria llena',
    joinedCount: 2,
    remainingSlots: 0,
  }),
]);
