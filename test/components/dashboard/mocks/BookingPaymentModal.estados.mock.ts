import { mockCreateBooking } from '../../../../src/mocks/paymentFlowMock';
import type { CardPaymentStartResponse } from '../../../../src/api/cardPayments';
import type { Booking } from '../../../../src/api/venue';

export const session: CardPaymentStartResponse = {
  paymentId: 'pay-1',
  reference: 'REF-1',
  status: 'pending',
  currency: 'COP',
  bookingAmountMinor: '4500000',
  platformFeeMinor: '225000',
  gatewayFeeEstimatedMinor: '180000',
  totalMinor: '4905000',
  internationalCardsAllowed: true,
  checkout: {
    sessionId: 'sess-1',
    checkoutScriptUrl: 'https://checkout.epayco.co/checkout.js',
    testMode: false,
  },
};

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

export const makeNombreDelTitularInput = () => ({
  target: { value: 'Ana Pérez' },
});

export const makeNumeroDeTarjetaInput = () => ({
  target: { value: '4242424242424242' },
});

export const makeVencimientoInput = () => ({ target: { value: '12/30' } });

export const makeCVCInput = () => ({ target: { value: '123' } });

export const mockEstablishmentId = "est-1";

export const makeModalInput = () => ({ queueLabel: '1 de 3' });

export const makeKeyDown = () => ({ key: 'Escape' });

export const makeModalInput2 = () => ({ audience: 'player' as const, variant: 'embedded' as const });

export const makeIt = () => ({ timeout: 15000 });

export const makeStartTenantCardPaymentResponse = () => ({
  ...session,
  internationalCardsAllowed: false,
});

export const sampleData = {
  status: 'cancelled',
  status2: 'expired',
  status3: 'confirmed',
} as const;
