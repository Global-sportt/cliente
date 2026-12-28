function subscriptionPayload(establishmentId: string) {
  return {
    establishmentId,
    status: 'pending_payment',
    planId: 'basic',
    planName: 'Básico',
    effectivePlanId: 'free',
    effectivePlanName: 'Gratuito',
    effectiveLimits: { spaces: 1, monthlyBookings: 50 },
    periodicity: 'monthly',
    priceMinor: '49900',
    currency: 'COP',
    currentPeriod: {
      startsAt: '2026-12-01T12:00:00.000Z',
      endsAt: '2027-01-01T12:00:00.000Z',
    },
    nextChargeAt: '2027-01-01T12:00:00.000Z',
    autoRenew: false,
    cancelAtPeriodEnd: false,
    pendingChange: null,
    periods: [],
    latestCharge: null,
  };
}

export const catalogPayload = {
  currency: 'COP',
  periodicities: ['monthly', 'quarterly', 'yearly'],
  plans: [
    {
      id: 'free',
      name: 'Gratuito',
      tier: 0,
      prices: null,
      limits: { spaces: 1, monthlyBookings: 50 },
      benefits: [],
    },
    {
      id: 'basic',
      name: 'Básico',
      tier: 1,
      prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
      limits: { spaces: 3, monthlyBookings: 500 },
      benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
    },
  ],
};

const checkoutPayload = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-pendiente',
  amountMinor: '49900',
  currency: 'COP',
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: true,
  },
};

export const mockEstablishmentId = 'est-1';

export const makePlan = () => ({ id: 'basic', name: 'Básico' });

export const makeHttp200CatalogPayload = () => ({ status: 200, data: catalogPayload });

export const makePlanNotFoundError = () => ({ status: 404, data: { code: 'PLAN_NOT_FOUND' as const } });

export const makeHttp200SubscriptionPayload = () => ({ status: 200, data: subscriptionPayload('est-1') });

export const makeHttp200SubscriptionPayload2 = () => ({ status: 200, data: subscriptionPayload('est-2') });

export const makeHttp201CheckoutPayload = () => ({ status: 201, data: checkoutPayload });

export const mockPAYMENT_SESSION = 'est-2';

export const makeHttp201Response = () => ({
  status: 201,
  data: { ...checkoutPayload, reference: 'ref-sede-2', chargeId: 'chg-2' },
});

export const makeBadGatewayError = () => ({ status: 502, data: { code: 'BAD_GATEWAY' as const } });

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const makeAlreadyActiveError = () => ({
  status: 409,
  data: { status: 409, code: 'ALREADY_ACTIVE' as const, message: 'Ya hay un plan activo.' },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeBadGatewayError2 = () => ({
  status: 502,
  data: { status: 502, code: 'BAD_GATEWAY' as const, message: 'Bad Gateway' },
});

export const makeInternalError = () => ({
  status: 500,
  data: { status: 500, code: 'INTERNAL' as const, message: 'Internal Server Error' },
});

export const makeNothingToPayError = () => ({
  status: 409,
  data: {
    status: 409,
    code: 'NOTHING_TO_PAY' as const,
    message: 'No hay un período pendiente de pago.',
  },
});

export const sampleData = {
  dialogValue: 1,
  dialogValue2: 2,
} as const;
