import type { VenueSubscription } from '../../../../src/api/subscriptions';

export function subscription(overrides: Partial<VenueSubscription> = {}): VenueSubscription {
  return {
    establishmentId: 'est-1',
    status: 'expired',
    planId: 'basic',
    planName: 'Básico',
    effectivePlanId: 'free',
    effectivePlanName: 'Gratuito',
    effectiveLimits: { spaces: 1, monthlyBookings: 50 },
    periodicity: 'monthly',
    priceMinor: '10000000',
    currency: 'COP',
    currentPeriod: { startsAt: '2026-11-01T05:00:00.000Z', endsAt: '2026-12-01T05:00:00.000Z' },
    nextChargeAt: null,
    autoRenew: false,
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
  };
}

export const mockEstablishmentId = "est-1";

export const makePausedSubscription = () => ({ status: 'paused' as const });

export const makeActiveSubscription = () => ({ status: 'active' as const });
