import type { PlanOffer, SubscriptionCheckout } from '../../../../src/api/subscriptions';

export const plan: PlanOffer = {
  id: 'basic',
  name: 'Básico',
  tier: 1,
  prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
  limits: { spaces: 3, monthlyBookings: 500 },
  benefits: [],
};

export const session: SubscriptionCheckout = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-1',
  amountMinor: '49900',
  currency: 'COP',
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: true,
  },
};

export const mockEstablishmentId = "est-1";

export const makeNetworkErrorError = () => ({
  status: 0,
  code: 'NETWORK_ERROR' as const,
  message: 'No pudimos conectar con el servidor.',
});

export const makePlanNotAvailableError = () => ({
  status: 403,
  code: 'PLAN_NOT_AVAILABLE' as const,
  message: 'El plan no está disponible para esta sede.',
});

export const makeTimeoutError = () => ({
  status: 0,
  code: 'TIMEOUT' as const,
  message: 'La solicitud tardó demasiado.',
});

export const makeSubscriptionExistsError = () => ({
  status: 409,
  code: 'SUBSCRIPTION_EXISTS' as const,
  message: 'La sede ya tiene suscripción.',
});

export const makeDialogInput = () => ({ plan: { ...plan, prices: null } });

export const makeChanged = () => ({
  ...session,
  chargeId: 'chg-2',
  reference: 'ref-2',
  amountMinor: '19900',
});

export const makeStartPendingPaymentResponse = () => ({ ...session, reference: '' });

export const makeNetworkErrorError2 = () => ({
  status: 0,
  code: 'NETWORK_ERROR' as const,
  message: 'timeout del proveedor',
});

export const makeStartPendingPaymentResponse2 = () => ({
  ...session,
  reference: 'ref-pendiente',
  amountMinor: '50000',
});

export const makeBadGatewayError = () => ({ status: 502, code: 'BAD_GATEWAY' as const, message: 'Bad Gateway' });

export const makeInternalError = () => ({ status: 500, code: 'INTERNAL' as const, message: 'Internal Server Error' });

export const makeRerender = () => ({ paymentBlocked: true });

export const makeDialogInput2 = () => ({ strict: true });

export const makeTimeoutError2 = () => ({
  status: 0,
  code: 'TIMEOUT' as const,
  message: 'timeout del proveedor',
});

export const makeDialogInput3 = () => ({ lastReadCount: 1 });

export const makeRerender2 = () => ({ lastReadCount: 2 });

export const makeNothingToPayError = () => ({
  status: 409,
  code: 'NOTHING_TO_PAY' as const,
  message: 'No hay un período pendiente de pago.',
});
