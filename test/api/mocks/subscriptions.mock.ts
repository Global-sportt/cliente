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
    },
    {
      id: 'basic',
      name: 'Básico',
      tier: 1,
      prices: { monthly: '49900', quarterly: '134730', yearly: 479040 },
      limits: { spaces: 3, monthlyBookings: 500 },
    },
    // Sin `limits`: la API no lo publica y el plan no se puede comparar.
    { id: 'roto', name: 'Sin límites', tier: 9, prices: null },
  ],
};

const subscriptionPayload = {
  establishmentId: 'est-1',
  status: 'active',
  planId: 'basic',
  planName: 'Básico',
  effectivePlanId: 'basic',
  effectivePlanName: 'Básico',
  effectiveLimits: { spaces: 3, monthlyBookings: 500 },
  periodicity: 'monthly',
  priceMinor: '49900',
  currency: 'COP',
  currentPeriod: {
    startsAt: '2026-12-01T12:00:00.000Z',
    endsAt: '2027-01-01T12:00:00.000Z',
  },
  nextChargeAt: '2027-01-01T12:00:00.000Z',
  graceEndsAt: '2027-01-08T12:00:00.000Z',
  autoRenew: true,
  cancelAtPeriodEnd: false,
  autoChargeConsent: {
    granted: true,
    grantedAt: '2026-12-01T12:00:00.000Z',
    revokedAt: null,
  },
  pendingChange: null,
  consents: {
    storedReference: {
      granted: true,
      grantedAt: '2026-12-01T12:00:00.000Z',
      revokedAt: null,
    },
    maskedCardData: {
      granted: false,
      grantedAt: null,
      revokedAt: '2026-12-05T12:00:00.000Z',
    },
  },
  periods: [
    {
      id: 'p1',
      startsAt: '2026-12-01T12:00:00.000Z',
      endsAt: '2027-01-01T12:00:00.000Z',
      dueAt: '2026-12-01T12:00:00.000Z',
      amountMinor: '49900',
      currency: 'COP',
      status: 'paid',
      paidAt: '2026-12-01T12:00:05.000Z',
    },
  ],
  latestCharge: {
    id: 'c1',
    reference: 'ref-1',
    status: 'approved',
    amountMinor: '49900',
    currency: 'COP',
    providerStatus: 'Aceptada',
    createdAt: '2026-12-01T12:00:00.000Z',
    confirmedAt: '2026-12-01T12:00:05.000Z',
  },
};

const checkoutPayload = {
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

const quotePayload = {
  id: 'quote-1',
  fromPlanId: 'basic',
  toPlanId: 'premium',
  amountMinor: '62500',
  currency: 'COP',
  remainingDays: 21,
  periodStart: '2026-12-01T12:00:00.000Z',
  periodEnd: '2027-01-01T12:00:00.000Z',
  expiresAt: '2026-12-13T13:00:00.000Z',
};

export const makeHttp200CatalogPayload = () => ({ status: 200, data: catalogPayload });

export const makeBenefits = () => ([{ capability: 'eventos.gestionar', label: 'Competencias' }]);

export const makeHttp200Currency = () => ({
  status: 200,
  data: { currency: 'COP' as const, plans: [] },
});

export const makeHttp200Currency2 = () => ({ status: 200, data: { currency: 'COP' as const } });

export const makeHttp200Plans = () => ({
  status: 200,
  data: {
    plans: [
      {
        id: 'basic',
        name: 'Básico',
        tier: 1,
        prices: { monthly: '49900', quarterly: '' },
        limits: { spaces: 3, monthlyBookings: 500 },
      },
    ],
    periodicities: 'mensual',
    currency: 42,
  },
});

export const makeHttp200Plans2 = () => ({
  status: 200,
  data: {
    plans: [
      { id: 'roto', name: 'Roto', tier: 1, prices: null, limits: { spaces: 'x', monthlyBookings: 1 } },
    ],
  },
});

export const makeHttp200Id = () => ({
  status: 200,
  data: {
    id: 'basic',
    name: 'Básico',
    tier: 1,
    prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
    limits: { spaces: 3, monthlyBookings: 500 },
    benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
  },
});

export const mockFetchPlanDetail = 'basic';

export const makeHttp200Id2 = () => ({
  status: 200,
  data: { id: 'basic', name: 'Básico', tier: 1, prices: null },
});

export const makePublicPayload = () => ({
  currency: 'COP' as const,
  periodicities: ['monthly', 'quarterly', 'yearly'],
  plans: [
    { id: 'free', name: 'Gratuito', prices: null, benefits: [] },
    {
      id: 'basic',
      name: 'Básico',
      prices: { monthly: '49900', quarterly: '134730', yearly: 479040 },
      benefits: [
        { capability: 'eventos.gestionar', label: 'Crear competencias' },
      ],
    },
    { id: 'roto', name: 'Sin nombre de beneficio', prices: null, benefits: [{ capability: 'x' }] },
  ],
});

export const makeHttp200Currency3 = () => ({
  status: 200,
  data: { currency: 'COP' as const, periodicities: [], plans: [] },
});

export const makeHttp200Plans3 = () => ({
  status: 200,
  data: {
    plans: [
      'basura',
      { id: '', name: 'Sin id', prices: null, benefits: [] },
      { id: 'raro', name: 'Raro', prices: { monthly: 'x' }, benefits: 'no' },
      {
        id: 'parcial',
        name: 'Parcial',
        prices: { monthly: '100', quarterly: '250', yearly: '900' },
        benefits: [null, { capability: 'x' }, { label: 'sin capacidad' }],
      },
    ],
    periodicities: ['monthly', 'semanal'],
  },
});

export const makeHttp200Currency4 = () => ({
  status: 200,
  data: { currency: 'COP' as const, plans: [{ id: 'free', name: 'Gratuito', prices: null }] },
});

export const makeHttp200Response = () => ({ status: 200, data: ['planes'] });

export const makeCases = () => ([[true, 'post'], [false, 'delete']] as const);

export const makeHttp200SubscriptionPayload = () => ({ status: 200, data: subscriptionPayload });

export const mockEstablishmentId = 'est-1';

export const makeNoneStatus = () => ({
  status: 200,
  data: {
    ...subscriptionPayload,
    status: 'none' as const,
    planId: 'free',
    planName: 'Gratuito',
    effectivePlanId: 'free',
    effectivePlanName: 'Gratuito',
    effectiveLimits: { spaces: 1, monthlyBookings: 50 },
    periodicity: null,
    priceMinor: null,
    currentPeriod: null,
    nextChargeAt: null,
    periods: [],
    latestCharge: null,
  },
});

export const mockEstablishmentId2 = 'est-2';

export const makeTrialingStatus = () => ({
  status: 200,
  data: { ...subscriptionPayload, status: 'trialing' as const },
});

export const makeHttp201CheckoutPayload = () => ({ status: 201, data: checkoutPayload });

export const makeStartSubscription = () => ({
  planId: 'basic',
  periodicity: 'quarterly' as const,
});

export const makePlanNotAvailableError = () => ({
  status: 403,
  data: { code: 'PLAN_NOT_AVAILABLE' as const, message: 'El plan no está disponible.' },
});

export const makeStartSubscription2 = () => ({
  planId: 'basic',
  periodicity: 'monthly' as const,
});

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const makeHttp201Response = () => ({
  status: 201,
  data: {
    ...checkoutPayload,
    checkout: { checkoutScriptUrl: 'https://gateway.test/checkout.js' },
  },
});

export const makeStartSubscription3 = () => ({ planId: 'basic', periodicity: 'monthly' as const });

export const makeHttp201Response2 = () => ({
  status: 201,
  data: {
    ...checkoutPayload,
    checkout: {
      ...checkoutPayload.checkout,
      checkoutScriptUrl: 'javascript:alert(1)',
    },
  },
});

export const makeHttp201QuotePayload = () => ({ status: 201, data: quotePayload });

export const mockQuoteId = 'quote-1';

export const makeHttp201Response3 = () => ({
  status: 201,
  data: {
    ...subscriptionPayload,
    pendingChange: {
      planId: 'free',
      effectiveAt: '2027-01-01T12:00:00.000Z',
    },
    cancelAtPeriodEnd: true,
  },
});

export const makeHttp200EstablishmentId = () => ({
  status: 200,
  data: {
    establishmentId: 'est-1',
    plan: { id: 'premium', name: 'Premium' },
    capabilities: ['noticias.crear', 42],
  },
});

export const mockSafeCheckoutUrl = 'https://gateway.test/checkout.js';

export const mockEmail = 'https://user:pass@gateway.test/x';

export const sampleData = {
  premium: 'premium',
  free: 'free',
  safeCheckoutUrlInput: 'javascript:alert(1)',
  dataTextHtmlHola: 'data:text/html,hola',
  emptyText: '',
} as const;
