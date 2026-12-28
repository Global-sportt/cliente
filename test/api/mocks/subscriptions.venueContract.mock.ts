const base = {
  establishmentId: 'est-1',
  status: 'active',
  planId: 'basic',
  planName: 'Básico',
  effectivePlanId: 'basic',
  effectivePlanName: 'Básico',
  effectiveLimits: { spaces: 3, monthlyBookings: 500 },
  currency: 'COP',
};

const checkout = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-1',
  amountMinor: '49900',
  currency: 'COP',
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: false,
  },
};

export const makePaidStatus = () => ({
  status: 200,
  data: {
    ...base,
    effectiveLimits: { spaces: '3', monthlyBookings: '500' },
    currentPeriod: { startsAt: '2026-12-01T00:00:00.000Z' },
    consents: {},
    periods: [
      null,
      {
        id: 'p1',
        startsAt: '2026-12-01T00:00:00.000Z',
        endsAt: '2027-01-01T00:00:00.000Z',
        amountMinor: '49900',
        status: 'paid' as const,
        paidAt: '',
      },
    ],
    latestCharge: {
      id: 'c1',
      reference: 'ref-1',
      status: 'approved' as const,
      amountMinor: 49900,
    },
  },
});

export const mockEstablishmentId = 'est-1';

export const makeRaroStatus = () => ({
  status: 200,
  data: {
    ...base,
    pendingChange: { planId: 'free' },
    periods: [
      { id: 'p1', startsAt: 'a', endsAt: 'b', amountMinor: '1', status: 'raro' as const },
      { id: 'p2', startsAt: 'a', endsAt: 'b', amountMinor: 'x', status: 'paid' as const },
    ],
    latestCharge: { id: 'c1', status: 'approved' as const, amountMinor: '5' },
  },
});

export const makeHttp200Response = () => ({ status: 200, data: ['est-1'] });

export const makeHttp200EstablishmentId = () => ({
  status: 200,
  data: { establishmentId: 'est-1', plan: { id: 'free', name: 'Gratuito' } },
});

export const makeHttp200EstablishmentId2 = () => ({
  status: 200,
  data: { establishmentId: 'est-1', plan: { id: 'free' } },
});

export const makeHttp200EstablishmentId3 = () => ({
  status: 200,
  data: {
    establishmentId: 'est-2',
    plan: { id: 'free', name: 'Gratuito' },
    capabilities: [],
  },
});

export const makeHttp201Reference = () => ({
  status: 201,
  data: {
    reference: 'ref-1',
    amountMinor: '49900',
    checkout: checkout.checkout,
  },
});

export const makeStartSubscription = () => ({
  planId: 'basic',
  periodicity: 'monthly' as const,
});

export const makeHttp201Response = () => ({
  status: 201,
  data: { ...checkout, amountMinor: null },
});

export const mockQuoteId = 'quote-1';

export const makeHttp201Checkout = () => ({ status: 201, data: checkout });

export const makeHttp201Response2 = () => ({
  status: 201,
  data: { ...checkout, period: { startsAt: '2027-01-01T00:00:00.000Z' } },
});

export const makeHttp201Response3 = () => ({
  status: 201,
  data: {
    ...checkout,
    period: {
      startsAt: '2027-01-01T00:00:00.000Z',
      endsAt: '2027-02-01T00:00:00.000Z',
    },
  },
});

export const makeHttp201Id = () => ({
  status: 201,
  data: {
    id: 'q1',
    fromPlanId: 'basic',
    toPlanId: 'premium',
    amountMinor: '62500',
  },
});

export const makeHttp201Response4 = () => ({ status: 201, data: 42 });

export const mockSafeCheckoutUrl = 'http://';

export const sampleData = {
  premium: 'premium',
} as const;
