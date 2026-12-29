import type { PlanCatalog, VenueSubscription } from '../../../../src/api/subscriptions';

export const catalog: PlanCatalog = {
  currency: 'COP',
  periodicities: ['monthly', 'quarterly', 'yearly'],
  plans: [
    { id: 'free', name: 'Gratuito', tier: 0, prices: null, limits: { spaces: 1, monthlyBookings: 50 }, benefits: [] },
    {
      id: 'basic',
      name: 'Básico',
      tier: 1,
      prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
      limits: { spaces: 3, monthlyBookings: 500 },
      benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
    },
    {
      id: 'premium',
      name: 'Premium',
      tier: 2,
      prices: { monthly: '99900', quarterly: '269730', yearly: '959040' },
      limits: { spaces: 10, monthlyBookings: 5000 },
      benefits: [{ capability: 'convocatorias.lanzar', label: 'Convocatorias' }],
    },
  ],
};

export const subscription: VenueSubscription = {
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
  autoRenew: true,
  cancelAtPeriodEnd: false,
  autoChargeConsent: { granted: true, grantedAt: '2026-12-01T12:00:00.000Z', revokedAt: null },
  pendingChange: null,
  consents: {
    storedReference: { granted: true, grantedAt: '2026-12-01T12:00:00.000Z', revokedAt: null },
    maskedCardData: { granted: false, grantedAt: null, revokedAt: '2026-12-05T12:00:00.000Z' },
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

export const checkoutSession = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-1',
  amountMinor: '62500',
  currency: 'COP',
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: true,
  },
};

export const quote = {
  id: 'quote-1',
  fromPlanId: 'basic',
  toPlanId: 'premium',
  amountMinor: '62500',
  currency: 'COP',
  remainingDays: 21,
  periodStart: '2026-12-01T12:00:00.000Z',
  periodEnd: '2027-01-01T12:00:00.000Z',
  expiresAt: '2026-12-20T13:00:00.000Z',
};

export const pendingSubscription: VenueSubscription = {
  ...subscription,
  status: 'pending_payment',
  effectivePlanId: 'free',
  effectivePlanName: 'Gratuito',
  effectiveLimits: { spaces: 1, monthlyBookings: 50 },
};

export const makePlan = () => ({ id: 'basic', name: 'Básico' });

export const makeTimeoutError = () => ({
  status: 0,
  code: 'TIMEOUT' as const,
  message: 'timeout del proveedor',
});

export const mockOwnerPlanFor = 'est-1';

export const makePlanNotFoundError = () => ({ status: 404, code: 'PLAN_NOT_FOUND' as const, message: 'El plan no existe.' });

export const makeSchedulePlanDowngradeResponse = () => ({
  ...subscription,
  pendingChange: { planId: 'free', effectiveAt: '2027-01-01T12:00:00.000Z' },
  cancelAtPeriodEnd: true,
});

export const mockEndsAt = '2027-02-01T12:00:00.000Z';

export const makeExpiredSchedulePlanDowngradeResponse = () => ({
  ...subscription,
  status: 'expired' as const,
  planId: 'free',
  planName: 'Gratuito',
  effectivePlanId: 'free',
  effectivePlanName: 'Gratuito',
  effectiveLimits: { spaces: 1, monthlyBookings: 50 },
  currentPeriod: null,
  pendingChange: null,
  cancelAtPeriodEnd: true,
});

export const makeNetworkErrorError = () => ({
  status: 0,
  code: 'NETWORK_ERROR' as const,
  message: 'timeout del proveedor',
});

export const makeNothingToPayError = () => ({
  status: 409,
  code: 'NOTHING_TO_PAY' as const,
  message: 'No hay un período pendiente de pago.',
});

export const makeNoneFetchVenueSubscriptionResponse = () => ({
  ...subscription,
  status: 'none' as const,
  planId: 'free',
  effectivePlanId: 'free',
  effectivePlanName: 'Gratuito',
});

export const makeBadGatewayError = () => ({ status: 502, code: 'BAD_GATEWAY' as const, message: 'Bad Gateway' });

export const makePendingPaymentFetchVenueSubscriptionResponse = () => ({
  ...subscription,
  status: 'pending_payment' as const,
  effectivePlanId: 'free',
  effectivePlanName: 'Gratuito',
});

export const makeInternalError = () => ({ status: 500, code: 'INTERNAL' as const, message: 'Internal Server Error' });

export const makeNotFoundError = () => ({ status: 404, code: 'NOT_FOUND' as const, message: 'sin suscripción' });

export const makeNoneFetchVenueSubscriptionResponse2 = () => ({ ...subscription, status: 'none' as const, planId: 'free', effectivePlanId: 'free', effectivePlanName: 'Gratuito' });

export const mockEndsAt2 = '2027-02-01T12:00:00Z';

export const makeRevoked = () => ({...subscription, autoChargeConsent: {granted:false, grantedAt:null, revokedAt:'2027-01-01T12:00:00Z'}});

export const mockGraceEndsAt = '2027-01-08T02:00:00.000Z';

export const makePendingPaymentFetchVenueSubscriptionResponse2 = () => ({
  ...subscription,
  status: 'pending_payment' as const,
  effectivePlanId: 'free',
  effectivePlanName: 'Gratuito',
  periods: [
    {
      id: 'p1',
      startsAt: '2027-01-01T12:00:00.000Z',
      endsAt: '2027-02-01T12:00:00.000Z',
      dueAt: '2027-01-01T12:00:00.000Z',
      amountMinor: '49900',
      currency: 'COP' as const,
      status: 'pending' as const,
      paidAt: null,
    },
  ],
});

export const mockOwnerPlanFor2 = 'est-2';

export const mockPlanId = 'free';

export const mockPlanName = 'Gratuito';

export const sampleData = {
  status: 'pending',
  panelPlanesRoute: '/panel/planes?periodId=anterior',
  amountMinor: '049900',
  timezone: 'Europe/Madrid',
} as const;
