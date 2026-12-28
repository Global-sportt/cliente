import type { SubscriptionCheckout } from '../../../src/api/subscriptions';

export const session: SubscriptionCheckout = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-1',
  amountMinor: '49900',
  currency: 'COP',
  period: null,
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: true,
  },
};

export const mockCode = 'X';

export const makeStartsAt = () => ({ startsAt: '2027-01-01T00:00:00.000Z' });

export const makeSessionPeriodKey = () => ({ period: { startsAt: ' ', endsAt: '2027-02-01' } });

export const makeSessionPeriodKey2 = () => ({
  period: {
    startsAt: '2027-01-01T00:00:00.000Z',
    endsAt: '2027-02-01T00:00:00.000Z',
  },
});

export const makeCurrentPeriod = () => ({
  ...session,
  // Aunque un objeto ajeno traiga fechas, no son de esta sesión.
  currentPeriod: { startsAt: '2026-12-01', endsAt: '2027-01-01' },
});

export const makeCheckoutFingerprint = () => ({ ...session, reference: 'ref-2' });

export const makeCheckoutFingerprint2 = () => ({ ...session, amountMinor: '19900' });

export const makeCheckoutFingerprint3 = () => ({ ...session, currency: 'USD' as const });

export const mockEndsAt = '2027-02-01';

export const mockWithPeriod = '2027-01-01';

export const makeCheckoutFingerprint4 = () => ({ ...session, reference: '' });

export const makeCheckoutFingerprint5 = () => ({ ...session, amountMinor: '' });

export const mockPeriodKeyLabel = '2027-01-01T00:00:00.000Z/2027-02-01T00:00:00.000Z';

export const sampleData = {
  message: 'fallo del proveedor',
  apiErrorValue: 400,
  apiErrorValue2: 404,
  apiErrorValue3: 409,
  zero: 0,
  apiErrorValue4: 500,
  apiErrorValue5: 502,
  emptyText: '',
} as const;
