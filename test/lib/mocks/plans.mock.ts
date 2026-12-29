import type { PlanOffer, VenueSubscription } from '../../../src/api/subscriptions';

export const paidPlan = (overrides: Partial<PlanOffer> = {}): PlanOffer => ({
  id: 'basic',
  name: 'Básico',
  tier: 1,
  prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
  limits: { spaces: 3, monthlyBookings: 500 },
  benefits: [],
  ...overrides,
});

export const freePlan = (): PlanOffer => ({
  id: 'free',
  name: 'Gratuito',
  tier: 0,
  prices: null,
  limits: { spaces: 1, monthlyBookings: 50 },
  benefits: [],
});

export const subscription = (overrides: Partial<VenueSubscription> = {}): VenueSubscription => ({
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
  currentPeriod: null,
  nextChargeAt: null,
  autoRenew: true,
  cancelAtPeriodEnd: false,
  autoChargeConsent: { granted: false, grantedAt: null, revokedAt: null },
  pendingChange: null,
  consents: {
    storedReference: { granted: false, grantedAt: null, revokedAt: null },
    maskedCardData: { granted: false, grantedAt: null, revokedAt: null },
  },
  periods: [],
  latestCharge: null,
  ...overrides,
});

export const makeUpgradeBannerVisible = () => ({ planId: 'free', activePromotions: 0 });

export const makeUpgradeBannerVisible2 = () => ({ planId: 'free', activePromotions: 1 });

export const makeUpgradeBannerVisible3 = () => ({ planId: 'basic', activePromotions: 0 });

export const makeUpgradeBannerVisible4 = () => ({ planId: null, activePromotions: 0 });

export const mockStartsAt = '2026-12-01';

export const mockEndsAt = '2026-12-20';

export const mockStartsAt2 = '2026-11-01';

export const mockEndsAt2 = '2026-11-30';

export const mockEndsAt3 = '2026-12-31';

export const mockActivePromotions = '2026-12-13';

export const mockPlanId = 'free';

export const makeShouldShowUpgradeBanner = () => ({ planId: 'free', promotions: [], today: '2026-12-13' });

export const mockPlanId2 = 'basic';

export const makePaidPlan = () => ({ prices: { monthly: '49900', quarterly: '1', yearly: '' } });

export const makePaidPlan2 = () => ({ id: 'premium', name: 'Premium', tier: 2 });

export const makeFindPlan = () => ({ currency: 'COP' as const, periodicities: ['monthly' as const], plans: [freePlan()] });

export const makeNotFoundError = () => ({ status: 404, code: 'NOT_FOUND' as const, message: 'x' });

export const makeInternalError = () => ({ status: 500, code: 'INTERNAL' as const, message: 'Internal Server Error' });

export const makeSubscription = () => ({ priceMinor: null, periodicity: null });

export const makeSubscription2 = () => ({ priceMinor: '0' });

export const makePaidPeriodLines = () => ([
  {
    id: 'old',
    startsAt: '2026-11-01T12:00:00.000Z',
    endsAt: '2026-12-01T12:00:00.000Z',
    dueAt: '2026-11-01T12:00:00.000Z',
    amountMinor: '49900',
    currency: 'COP' as const,
    status: 'paid' as const,
    paidAt: '2026-11-01T12:00:05.000Z',
  },
  {
    id: 'new',
    startsAt: '2026-12-01T12:00:00.000Z',
    endsAt: '2027-01-01T12:00:00.000Z',
    dueAt: '2026-12-01T12:00:00.000Z',
    amountMinor: '49900',
    currency: 'COP' as const,
    status: 'pending' as const,
    paidAt: null,
  },
]);

export const makeConsentLabel = () => ({ granted: true, grantedAt: null, revokedAt: null });

export const makeConsentLabel2 = () => ({ granted: false, grantedAt: null, revokedAt: null });

export const makeConsentLabel3 = () => ({
  granted: true,
  grantedAt: '2026-12-01T12:00:00.000Z',
  revokedAt: '2026-12-05T12:00:00.000Z',
});

export const makePendingPaymentSubscription = () => ({ status: 'pending_payment' as const, effectivePlanId: 'free' });

export const makeActiveSubscription = () => ({ status: 'active' as const });

export const makePendingPaymentSubscription2 = () => ({ status: 'pending_payment' as const });

export const makeNoneSubscription = () => ({ status: 'none' as const });

export const makeCheckoutAvailability = () => ({ plan: paidPlan(), subscription: null });

export const makeCheckoutAvailability2 = () => ({ plan: freePlan(), subscription: null });

export const makeCheckoutAvailability3 = () => ({
  plan: paidPlan(),
  subscription: null,
  subscriptionKnown: false,
});

export const makeCheckoutAvailability4 = () => ({
  plan: paidPlan(),
  subscription: subscription(),
  subscriptionKnown: false,
});

export const makeCheckoutAvailability5 = () => ({
  plan: paidPlan({ prices: { monthly: '', quarterly: '', yearly: '' } }),
  subscription: null,
});

export const makePaidPlan3 = () => ({ id: 'premium', tier: 2 });

export const makePaidPlan4 = () => ({ tier: 2 });

export const sampleData = {
  free: 'free',
  gratuito: 'Gratuito',
  monthly: 'monthly',
  yearly: 'yearly',
  quarterly: 'quarterly',
  none: 'none',
  pendingPayment: 'pending_payment',
  paused: 'paused',
  planTransitionValue: 1,
  zero: 0,
} as const;
