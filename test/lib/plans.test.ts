import {
  sampleData,
  paidPlan,
  freePlan,
  subscription,
  makeUpgradeBannerVisible,
  makeUpgradeBannerVisible2,
  makeUpgradeBannerVisible3,
  makeUpgradeBannerVisible4,
  mockStartsAt,
  mockEndsAt,
  mockStartsAt2,
  mockEndsAt2,
  mockEndsAt3,
  mockActivePromotions,
  mockPlanId,
  makeShouldShowUpgradeBanner,
  mockPlanId2,
  makePaidPlan,
  makePaidPlan2,
  makeFindPlan,
  makeNotFoundError,
  makeInternalError,
  makeSubscription,
  makeSubscription2,
  makePaidPeriodLines,
  makeConsentLabel,
  makeConsentLabel2,
  makeConsentLabel3,
  makePendingPaymentSubscription,
  makeActiveSubscription,
  makePendingPaymentSubscription2,
  makeNoneSubscription,
  makeCheckoutAvailability,
  makeCheckoutAvailability2,
  makeCheckoutAvailability3,
  makeCheckoutAvailability4,
  makeCheckoutAvailability5,
  makePaidPlan3,
  makePaidPlan4,
} from './mocks/plans.mock';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/client';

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
} from '../../src/lib/plans';

describe('aviso de mejora del plan Free', () => {
  it('solo se pinta en el plan Free y sin promociones vigentes', () => {
    expect(upgradeBannerVisible(makeUpgradeBannerVisible())).toBe(true);
    expect(upgradeBannerVisible(makeUpgradeBannerVisible2())).toBe(false);
    expect(upgradeBannerVisible(makeUpgradeBannerVisible3())).toBe(false);
    expect(upgradeBannerVisible(makeUpgradeBannerVisible4())).toBe(false);
  });

  it('considera solo promociones activas dentro de su vigencia', () => {
    const promotions = [
      { status: 'active' as const, startsAt: mockStartsAt, endsAt: mockEndsAt },
      { status: 'active' as const, startsAt: mockStartsAt2, endsAt: mockEndsAt2 },
      { status: 'inactive' as const, startsAt: mockStartsAt, endsAt: mockEndsAt3 },
    ];

    expect(activePromotions(promotions, mockActivePromotions)).toHaveLength(1);
    expect(
      shouldShowUpgradeBanner({
        planId: mockPlanId,
        promotions,
        today: mockActivePromotions,
      }),
    ).toBe(false);
    expect(
      shouldShowUpgradeBanner(makeShouldShowUpgradeBanner()),
    ).toBe(true);
  });

  it('reconoce el plan Free por identificador, no por nombre visible', () => {
    expect(isFreePlan(sampleData.free)).toBe(true);
    expect(isFreePlan(sampleData.gratuito)).toBe(false);
    expect(isFreePlan(null)).toBe(false);
  });

  it('solo el dueño con lectura de promociones confirmada ve el aviso', () => {
    const base = {
      isOwner: true,
      planId: mockPlanId,
      promotionsState: 'ready' as const,
      activePromotions: 0,
    };
    expect(planBannerVisible(base)).toBe(true);
    expect(planBannerVisible({ ...base, isOwner: false })).toBe(false);
    expect(planBannerVisible({ ...base, promotionsState: 'loading' })).toBe(false);
    expect(planBannerVisible({ ...base, promotionsState: 'error' })).toBe(false);
    expect(planBannerVisible({ ...base, activePromotions: null })).toBe(false);
    expect(planBannerVisible({ ...base, planId: mockPlanId2 })).toBe(false);
    expect(planBannerVisible({ ...base, planId: null })).toBe(false);
  });
});

describe('catálogo de planes', () => {
  it('devuelve el precio de cada periodicidad que publica la API', () => {
    expect(planPriceFor(paidPlan(), sampleData.monthly)).toBe('49900');
    expect(planPriceFor(paidPlan(), sampleData.yearly)).toBe('479040');
    expect(planPriceFor(freePlan(), sampleData.monthly)).toBeNull();
  });

  it('formatea precio por periodicidad y no inventa importes', () => {
    expect(planPriceLabel(paidPlan(), sampleData.monthly)).toBe('$ 49.900 / mes');
    expect(planPriceLabel(paidPlan(), sampleData.quarterly)).toBe('$ 134.730 / trimestre');
    expect(planPriceLabel(freePlan(), sampleData.monthly)).toBe('Consultar');
  });

  it('lista las periodicidades contratables del plan', () => {
    expect(planPeriodicities(paidPlan())).toEqual(['monthly', 'quarterly', 'yearly']);
    expect(planPeriodicities(freePlan())).toEqual([]);
    expect(
      planPeriodicities(
        paidPlan(makePaidPlan()),
      ),
    ).toEqual(['monthly', 'quarterly']);
  });

  it('describe los límites comerciales en texto', () => {
    expect(planLimitLines(freePlan())).toEqual(['1 cancha', '50 reservas al mes']);
    expect(planLimitLines(paidPlan())).toEqual(['3 canchas', '500 reservas al mes']);
  });

  it('ordena por nivel comercial y busca por identificador', () => {
    const premium = paidPlan(makePaidPlan2());
    expect(sortPlans([premium, paidPlan(), freePlan()]).map((plan) => plan.id)).toEqual([
      'free',
      'basic',
      'premium',
    ]);
    expect(
      findPlan(makeFindPlan(), sampleData.free)
        ?.name,
    ).toBe('Gratuito');
    expect(findPlan(null, sampleData.free)).toBeNull();
  });

  it('traduce periodicidades', () => {
    expect(periodicityLabel(sampleData.monthly)).toBe('mes');
    expect(periodicityLabel(sampleData.quarterly)).toBe('trimestre');
    expect(periodicityLabel(sampleData.yearly)).toBe('año');
    expect(periodicityName(sampleData.quarterly)).toBe('Trimestral');
  });

  it('clasifica el fallo del endpoint sin filtrar el texto técnico', () => {
    expect(
      planEndpointFailure(new ApiError(404, makeNotFoundError())),
    ).toBe('missing');
    expect(
      planEndpointFailure(
        new ApiError(500, makeInternalError()),
      ),
    ).toBe('server');
    expect(planEndpointFailure(new Error('boom'))).toBeNull();
  });
});

describe('estado de la suscripción', () => {
  it('etiqueta estados reales de la API incluido `none`', () => {
    expect(subscriptionStatusLabel(sampleData.none)).toBe('Sin suscripción');
    expect(subscriptionStatusLabel(sampleData.pendingPayment)).toBe('Pago pendiente');
    expect(subscriptionStatusLabel(sampleData.paused)).toBe('En pausa');
  });

  it('formatea el importe y el período según la API', () => {
    expect(subscriptionAmountLabel(subscription())).toBe('$ 49.900 / mes');
    expect(
      subscriptionAmountLabel(subscription(makeSubscription())),
    ).toBe('Sin cobro');
    expect(subscriptionAmountLabel(subscription(makeSubscription2()))).toBe('Gratis');
  });

  it('ordena los períodos del más reciente al más viejo con su estado', () => {
    const lines = periodLines(makePaidPeriodLines());

    expect(lines.map((line) => line.id)).toEqual(['new', 'old']);
    expect(lines[0].detail).toBe('$ 49.900 · Pendiente');
  });

  it('muestra un consentimiento revocado como revocado', () => {
    expect(consentLabel(makeConsentLabel())).toBe(
      'autorizado',
    );
    expect(consentLabel(makeConsentLabel2())).toBe(
      'no autorizado',
    );
    expect(
      consentLabel(makeConsentLabel3()),
    ).toBe('revocado');
  });

  it('detecta el pago pendiente de confirmación del proveedor', () => {
    expect(
      awaitingProviderConfirmation(
        subscription(makePendingPaymentSubscription()),
      ),
    ).toBe(true);
    expect(awaitingProviderConfirmation(subscription(makeActiveSubscription()))).toBe(false);
    expect(subscriptionCanPayPending(subscription(makePendingPaymentSubscription2()))).toBe(true);
    expect(subscriptionCanPayPending(subscription(makeNoneSubscription()))).toBe(false);
  });
});

describe('contratación y cambios de plan', () => {
  it('solo ofrece contratar planes de pago que no sean el actual', () => {
    expect(checkoutAvailability(makeCheckoutAvailability())).toEqual({
      available: true,
      reason: null,
    });
    expect(
      checkoutAvailability(makeCheckoutAvailability2()).reason,
    ).toBe('free');
    expect(
      checkoutAvailability({ plan: paidPlan(), subscription: subscription() }).reason,
    ).toBe('current');
  });

  it('no ofrece alta mientras el estado de la suscripción es desconocido', () => {
    // Sin la suscripción leída no se sabe si la sede ya la tiene: el estado es
    // desconocido, nunca "libre", porque un alta a ciegas duplicaría el cobro.
    expect(
      checkoutAvailability(makeCheckoutAvailability3()),
    ).toEqual({ available: false, reason: 'unknown' });
    expect(
      checkoutAvailability(makeCheckoutAvailability4()).reason,
    ).toBe('unknown');
  });

  it('no ofrece checkout de un plan sin precio publicado', () => {
    expect(
      checkoutAvailability(makeCheckoutAvailability5()).available,
    ).toBe(false);
  });

  it('distingue ascenso y descenso por nivel comercial', () => {
    expect(
      planTransition(paidPlan(makePaidPlan3()), subscription(), sampleData.planTransitionValue),
    ).toBe('upgrade');
    expect(planTransition(freePlan(), subscription(), sampleData.planTransitionValue)).toBe('downgrade');
    expect(planTransition(paidPlan(), subscription(), sampleData.planTransitionValue)).toBeNull();
    expect(
      planTransition(paidPlan(makePaidPlan4()), subscription(makeNoneSubscription()), sampleData.zero),
    ).toBeNull();
  });
});
