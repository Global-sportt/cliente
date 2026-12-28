import { mockCreateBooking } from '../../../../src/mocks/paymentFlowMock';
import type { Booking } from '../../../../src/api/venue';

export function makeBooking(): Booking {
  return mockCreateBooking({
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'player-1',
    paymentMethod: 'card',
    startsAt: '2026-12-05T15:00:00.000Z',
    endsAt: '2026-12-05T16:00:00.000Z',
  });
}

export const mockEstablishmentId = "est-1";

export const makeNombreDelTitularInput = () => ({
  target: { value: 'Ana Pérez' },
});

export const makeNumeroDeTarjetaInput = () => ({
  target: { value: '4242424242424242' },
});

export const makeVencimientoInput = () => ({ target: { value: '12/30' } });

export const makeCVCInput = () => ({ target: { value: '123' } });

export const makeModalInput = () => ({ audience: 'player' as const, variant: 'embedded' as const });
