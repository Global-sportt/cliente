import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import type { PlanOffer, VenueSubscription } from '../api/subscriptions';
import {
  activePromotions,
  awaitingProviderConfirmation,
  checkoutAvailability,
  consentLabel,
  findPlan,
  isFreePlan,
  periodLines,
  periodicityLabel,
  periodicityName,
  planEndpointFailure,
  planLimitLines,
  planPeriodicities,
  planPriceFor,
  planPriceLabel,
  planBannerVisible,
  planTransition,
  shouldShowUpgradeBanner,
  sortPlans,
  subscriptionAmountLabel,
  subscriptionCanPayPending,
  subscriptionStatusLabel,
  upgradeBannerVisible,
} from './plans';

const paidPlan = (overrides: Partial<PlanOffer> = {}): PlanOffer => ({
  id: 'basic',
  name: 'Básico',
  tier: 1,
  prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
  limits: { spaces: 3, monthlyBookings: 500 },
  benefits: [],
  ...overrides,
});

const freePlan = (): PlanOffer => ({
  id: 'free',
  name: 'Gratuito',
  tier: 0,
  prices: null,
  limits: { spaces: 1, monthlyBookings: 50 },
  benefits: [],
});

const subscription = (overrides: Partial<VenueSubscription> = {}): VenueSubscription => ({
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

describe('aviso de mejora del plan Free', () => {
  it('solo se pinta en el plan Free y sin promociones vigentes', () => {
    expect(upgradeBannerVisible({ planId: 'free', activePromotions: 0 })).toBe(true);
    expect(upgradeBannerVisible({ planId: 'free', activePromotions: 1 })).toBe(false);
    expect(upgradeBannerVisible({ planId: 'basic', activePromotions: 0 })).toBe(false);
    expect(upgradeBannerVisible({ planId: null, activePromotions: 0 })).toBe(false);
  });

  it('considera solo promociones activas dentro de su vigencia', () => {
    const promotions = [
      { status: 'active' as const, startsAt: '2026-12-01', endsAt: '2026-12-20' },
      { status: 'active' as const, startsAt: '2026-11-01', endsAt: '2026-11-30' },
      { status: 'inactive' as const, startsAt: '2026-12-01', endsAt: '2026-12-31' },
    ];

    expect(activePromotions(promotions, '2026-12-13')).toHaveLength(1);
    expect(
      shouldShowUpgradeBanner({
        planId: 'free',
        promotions,
        today: '2026-12-13',
      }),
    ).toBe(false);
    expect(
      shouldShowUpgradeBanner({ planId: 'free', promotions: [], today: '2026-12-13' }),
    ).toBe(true);
  });

  it('reconoce el plan Free por identificador, no por nombre visible', () => {
    expect(isFreePlan('free')).toBe(true);
    expect(isFreePlan('Gratuito')).toBe(false);
    expect(isFreePlan(null)).toBe(false);
  });

  it('solo el dueño con lectura de promociones confirmada ve el aviso', () => {
    const base = {
      isOwner: true,
      planId: 'free',
      promotionsState: 'ready' as const,
      activePromotions: 0,
    };
    expect(planBannerVisible(base)).toBe(true);
    expect(planBannerVisible({ ...base, isOwner: false })).toBe(false);
    expect(planBannerVisible({ ...base, promotionsState: 'loading' })).toBe(false);
    expect(planBannerVisible({ ...base, promotionsState: 'error' })).toBe(false);
    expect(planBannerVisible({ ...base, activePromotions: null })).toBe(false);
    expect(planBannerVisible({ ...base, planId: 'basic' })).toBe(false);
    expect(planBannerVisible({ ...base, planId: null })).toBe(false);
  });
});

describe('catálogo de planes', () => {
  it('devuelve el precio de cada periodicidad que publica la API', () => {
    expect(planPriceFor(paidPlan(), 'monthly')).toBe('49900');
    expect(planPriceFor(paidPlan(), 'yearly')).toBe('479040');
    expect(planPriceFor(freePlan(), 'monthly')).toBeNull();
  });

  it('formatea precio por periodicidad y no inventa importes', () => {
    expect(planPriceLabel(paidPlan(), 'monthly')).toBe('$ 49.900 / mes');
    expect(planPriceLabel(paidPlan(), 'quarterly')).toBe('$ 134.730 / trimestre');
    expect(planPriceLabel(freePlan(), 'monthly')).toBe('Consultar');
  });

  it('lista las periodicidades contratables del plan', () => {
    expect(planPeriodicities(paidPlan())).toEqual(['monthly', 'quarterly', 'yearly']);
    expect(planPeriodicities(freePlan())).toEqual([]);
    expect(
      planPeriodicities(
        paidPlan({ prices: { monthly: '49900', quarterly: '1', yearly: '' } }),
      ),
    ).toEqual(['monthly', 'quarterly']);
  });

  it('describe los límites comerciales en texto', () => {
    expect(planLimitLines(freePlan())).toEqual(['1 cancha', '50 reservas al mes']);
    expect(planLimitLines(paidPlan())).toEqual(['3 canchas', '500 reservas al mes']);
  });

  it('ordena por nivel comercial y busca por identificador', () => {
    const premium = paidPlan({ id: 'premium', name: 'Premium', tier: 2 });
    expect(sortPlans([premium, paidPlan(), freePlan()]).map((plan) => plan.id)).toEqual([
      'free',
      'basic',
      'premium',
    ]);
    expect(
      findPlan({ currency: 'COP', periodicities: ['monthly'], plans: [freePlan()] }, 'free')
        ?.name,
    ).toBe('Gratuito');
    expect(findPlan(null, 'free')).toBeNull();
  });

  it('traduce periodicidades', () => {
    expect(periodicityLabel('monthly')).toBe('mes');
    expect(periodicityLabel('quarterly')).toBe('trimestre');
    expect(periodicityLabel('yearly')).toBe('año');
    expect(periodicityName('quarterly')).toBe('Trimestral');
  });

  it('clasifica el fallo del endpoint sin filtrar el texto técnico', () => {
    expect(
      planEndpointFailure(new ApiError(404, { status: 404, code: 'NOT_FOUND', message: 'x' })),
    ).toBe('missing');
    expect(
      planEndpointFailure(
        new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Internal Server Error' }),
      ),
    ).toBe('server');
    expect(planEndpointFailure(new Error('boom'))).toBeNull();
  });
});

describe('estado de la suscripción', () => {
  it('etiqueta estados reales de la API incluido `none`', () => {
    expect(subscriptionStatusLabel('none')).toBe('Sin suscripción');
    expect(subscriptionStatusLabel('pending_payment')).toBe('Pago pendiente');
    expect(subscriptionStatusLabel('paused')).toBe('En pausa');
  });

  it('formatea el importe y el período según la API', () => {
    expect(subscriptionAmountLabel(subscription())).toBe('$ 49.900 / mes');
    expect(
      subscriptionAmountLabel(subscription({ priceMinor: null, periodicity: null })),
    ).toBe('Sin cobro');
    expect(subscriptionAmountLabel(subscription({ priceMinor: '0' }))).toBe('Gratis');
  });

  it('ordena los períodos del más reciente al más viejo con su estado', () => {
    const lines = periodLines([
      {
        id: 'old',
        startsAt: '2026-11-01T12:00:00.000Z',
        endsAt: '2026-12-01T12:00:00.000Z',
        dueAt: '2026-11-01T12:00:00.000Z',
        amountMinor: '49900',
        currency: 'COP',
        status: 'paid',
        paidAt: '2026-11-01T12:00:05.000Z',
      },
      {
        id: 'new',
        startsAt: '2026-12-01T12:00:00.000Z',
        endsAt: '2027-01-01T12:00:00.000Z',
        dueAt: '2026-12-01T12:00:00.000Z',
        amountMinor: '49900',
        currency: 'COP',
        status: 'pending',
        paidAt: null,
      },
    ]);

    expect(lines.map((line) => line.id)).toEqual(['new', 'old']);
    expect(lines[0].detail).toBe('$ 49.900 · Pendiente');
  });

  it('muestra un consentimiento revocado como revocado', () => {
    expect(consentLabel({ granted: true, grantedAt: null, revokedAt: null })).toBe(
      'autorizado',
    );
    expect(consentLabel({ granted: false, grantedAt: null, revokedAt: null })).toBe(
      'no autorizado',
    );
    expect(
      consentLabel({
        granted: true,
        grantedAt: '2026-12-01T12:00:00.000Z',
        revokedAt: '2026-12-05T12:00:00.000Z',
      }),
    ).toBe('revocado');
  });

  it('detecta el pago pendiente de confirmación del proveedor', () => {
    expect(
      awaitingProviderConfirmation(
        subscription({ status: 'pending_payment', effectivePlanId: 'free' }),
      ),
    ).toBe(true);
    expect(awaitingProviderConfirmation(subscription({ status: 'active' }))).toBe(false);
    expect(subscriptionCanPayPending(subscription({ status: 'pending_payment' }))).toBe(true);
    expect(subscriptionCanPayPending(subscription({ status: 'none' }))).toBe(false);
  });
});

describe('contratación y cambios de plan', () => {
  it('solo ofrece contratar planes de pago que no sean el actual', () => {
    expect(checkoutAvailability({ plan: paidPlan(), subscription: null })).toEqual({
      available: true,
      reason: null,
    });
    expect(
      checkoutAvailability({ plan: freePlan(), subscription: null }).reason,
    ).toBe('free');
    expect(
      checkoutAvailability({ plan: paidPlan(), subscription: subscription() }).reason,
    ).toBe('current');
  });

  it('no ofrece alta mientras el estado de la suscripción es desconocido', () => {
    // Sin la suscripción leída no se sabe si la sede ya la tiene: el estado es
    // desconocido, nunca "libre", porque un alta a ciegas duplicaría el cobro.
    expect(
      checkoutAvailability({
        plan: paidPlan(),
        subscription: null,
        subscriptionKnown: false,
      }),
    ).toEqual({ available: false, reason: 'unknown' });
    expect(
      checkoutAvailability({
        plan: paidPlan(),
        subscription: subscription(),
        subscriptionKnown: false,
      }).reason,
    ).toBe('unknown');
  });

  it('no ofrece checkout de un plan sin precio publicado', () => {
    expect(
      checkoutAvailability({
        plan: paidPlan({ prices: { monthly: '', quarterly: '', yearly: '' } }),
        subscription: null,
      }).available,
    ).toBe(false);
  });

  it('distingue ascenso y descenso por nivel comercial', () => {
    expect(
      planTransition(paidPlan({ id: 'premium', tier: 2 }), subscription(), 1),
    ).toBe('upgrade');
    expect(planTransition(freePlan(), subscription(), 1)).toBe('downgrade');
    expect(planTransition(paidPlan(), subscription(), 1)).toBeNull();
    expect(
      planTransition(paidPlan({ tier: 2 }), subscription({ status: 'none' }), 0),
    ).toBeNull();
  });
});
