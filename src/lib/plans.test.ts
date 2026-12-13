import { describe, expect, it } from 'vitest';
import type { PlanCatalog, PlanOffer, VenueSubscription } from '../api/subscriptions';
import {
  acceptedConsents,
  activePromotions,
  checkoutAvailability,
  consentOptions,
  findPlan,
  formatBillingDate,
  historyLines,
  isFreePlan,
  maskedPaymentMethodLabel,
  periodicityName,
  planPriceLabel,
  shouldShowUpgradeBanner,
  sortPlans,
  subscriptionAmountLabel,
  subscriptionCanPause,
  subscriptionCanResume,
  subscriptionStatusLabel,
  upgradeBannerVisible,
} from './plans';

const plan = (overrides: Partial<PlanOffer> = {}): PlanOffer => ({
  id: 'basic',
  name: 'Básico',
  priceMinor: '4999000',
  currency: 'COP',
  periodicity: 'monthly',
  benefits: [],
  ...overrides,
});

const catalog = (overrides: Partial<PlanCatalog> = {}): PlanCatalog => ({
  currency: 'COP',
  plans: [plan({ id: 'free', name: 'Free', priceMinor: '0' }), plan()],
  checkout: { supported: true, consents: { savedCard: true, autoCharge: true } },
  ...overrides,
});

const subscription = (overrides: Partial<VenueSubscription> = {}): VenueSubscription => ({
  id: 'sub-1',
  planId: 'basic',
  planName: 'Básico',
  status: 'active',
  amountMinor: '4999000',
  currency: 'COP',
  periodicity: 'monthly',
  startedAt: '2026-11-01T12:00:00.000Z',
  currentPeriodStart: '2026-12-01T12:00:00.000Z',
  currentPeriodEnd: '2027-01-01T12:00:00.000Z',
  nextChargeAt: '2027-01-01T12:00:00.000Z',
  pausedAt: null,
  paymentMethod: { brand: 'visa', last4: '4242', expMonth: 8, expYear: 2029 },
  consents: { savedCard: true, autoCharge: true },
  history: [],
  ...overrides,
});

describe('aviso de mejora de plan', () => {
  it('solo aplica al plan free', () => {
    expect(upgradeBannerVisible({ planId: 'free', activePromotions: 0 })).toBe(true);
    expect(upgradeBannerVisible({ planId: 'basic', activePromotions: 0 })).toBe(false);
    expect(upgradeBannerVisible({ planId: null, activePromotions: 0 })).toBe(false);
    expect(isFreePlan('free')).toBe(true);
    expect(isFreePlan('Free')).toBe(false);
  });

  it('se oculta cuando hay una promoción vigente', () => {
    expect(upgradeBannerVisible({ planId: 'free', activePromotions: 1 })).toBe(false);
  });

  it('cuenta solo promociones activas dentro de su ventana', () => {
    const today = '2026-12-13';
    const promotions = [
      { status: 'active' as const, startsAt: '2026-12-01', endsAt: '2026-12-31' },
      { status: 'inactive' as const, startsAt: '2026-12-01', endsAt: '2026-12-31' },
      { status: 'active' as const, startsAt: '2026-12-20', endsAt: '2026-12-31' },
      { status: 'active' as const, startsAt: '2026-11-01', endsAt: '2026-12-01' },
    ];

    expect(activePromotions(promotions, today)).toHaveLength(1);
    expect(shouldShowUpgradeBanner({ planId: 'free', promotions: [], today })).toBe(true);
    expect(shouldShowUpgradeBanner({ planId: 'free', promotions, today })).toBe(false);
    expect(shouldShowUpgradeBanner({ planId: 'basic', promotions: [], today })).toBe(false);
  });
});

describe('catálogo de planes', () => {
  it('muestra el precio con la periodicidad que publica la API', () => {
    expect(planPriceLabel(plan())).toBe('$ 49.990 / mes');
    expect(planPriceLabel(plan({ periodicity: 'yearly' }))).toBe('$ 49.990 / año');
    expect(planPriceLabel(plan({ priceMinor: '0' }))).toBe('Gratis');
  });

  it('ordena por precio ascendente y luego por nombre', () => {
    const sorted = sortPlans([
      plan({ id: 'premium', name: 'Premium', priceMinor: '9990000' }),
      plan({ id: 'free', name: 'Free', priceMinor: '0' }),
      plan({ id: 'basic', name: 'Básico', priceMinor: '4999000' }),
    ]);

    expect(sorted.map((item) => item.id)).toEqual(['free', 'basic', 'premium']);
  });

  it('encuentra el plan por id sin comparar nombres', () => {
    expect(findPlan(catalog(), 'basic')?.priceMinor).toBe('4999000');
    expect(findPlan(catalog(), 'premium')).toBeNull();
    expect(findPlan(null, 'basic')).toBeNull();
  });

  it('traduce la periodicidad', () => {
    expect(periodicityName('monthly')).toBe('Mensual');
    expect(periodicityName('yearly')).toBe('Anual');
  });
});

describe('checkout de suscripción', () => {
  it('solo habilita planes de pago distintos al actual y con soporte explícito', () => {
    expect(
      checkoutAvailability({
        catalog: catalog(),
        plan: plan({ id: 'premium' }),
        subscription: subscription(),
      }),
    ).toEqual({ available: true, reason: null });

    expect(
      checkoutAvailability({
        catalog: catalog(),
        plan: plan({ id: 'free', priceMinor: '0' }),
        subscription: subscription(),
      }),
    ).toEqual({ available: false, reason: 'free' });

    expect(
      checkoutAvailability({ catalog: catalog(), plan: plan(), subscription: subscription() }),
    ).toEqual({ available: false, reason: 'current' });

    expect(
      checkoutAvailability({
        catalog: catalog({
          checkout: { supported: false, consents: { savedCard: false, autoCharge: false } },
        }),
        plan: plan({ id: 'premium' }),
        subscription: subscription(),
      }),
    ).toEqual({ available: false, reason: 'unsupported' });

    expect(
      checkoutAvailability({ catalog: null, plan: plan(), subscription: null }),
    ).toEqual({ available: false, reason: 'missing' });
  });

  it('permite volver a contratar un plan cancelado', () => {
    expect(
      checkoutAvailability({
        catalog: catalog(),
        plan: plan(),
        subscription: subscription({ status: 'cancelled' }),
      }).available,
    ).toBe(true);
  });

  it('separa los consentimientos y solo muestra los soportados', () => {
    const both = consentOptions({ savedCard: true, autoCharge: true });
    expect(both.map((option) => option.id)).toEqual(['savedCard', 'autoCharge']);
    expect(both[1].detail).toMatch(/revocarlo/);

    expect(consentOptions({ savedCard: false, autoCharge: false })).toHaveLength(0);

    expect(
      acceptedConsents({ savedCard: true, autoCharge: false }, { savedCard: true, autoCharge: true }),
    ).toEqual({ savedCard: true, autoCharge: false });

    expect(
      acceptedConsents({ savedCard: true, autoCharge: true }, { autoCharge: true }),
    ).toEqual({ savedCard: false, autoCharge: true });
  });
});

describe('suscripción de la sede', () => {
  it('muestra importe y periodo de la API', () => {
    expect(subscriptionAmountLabel(subscription())).toBe('$ 49.990 / mes');
    expect(subscriptionAmountLabel(subscription({ amountMinor: '0' }))).toBe('Gratis');
  });

  it('traduce estados y habilita pausa o reactivación', () => {
    expect(subscriptionStatusLabel('past_due')).toBe('Pago pendiente');
    expect(subscriptionCanPause(subscription())).toBe(true);
    expect(subscriptionCanResume(subscription())).toBe(false);
    expect(subscriptionCanPause(subscription({ status: 'paused' }))).toBe(false);
    expect(subscriptionCanResume(subscription({ status: 'paused' }))).toBe(true);
    expect(subscriptionCanPause(null)).toBe(false);
  });

  it('describe el historial ordenado de más reciente a más antiguo', () => {
    const lines = historyLines(
      [
        {
          id: 'h1',
          type: 'created',
          at: '2026-11-01T12:00:00.000Z',
          fromPlanId: null,
          toPlanId: 'basic',
          amountMinor: '4999000',
          currency: 'COP',
        },
        {
          id: 'h2',
          type: 'plan_change',
          at: '2026-12-02T12:00:00.000Z',
          fromPlanId: 'basic',
          toPlanId: 'free',
          amountMinor: '0',
          currency: 'COP',
        },
        {
          id: 'h3',
          type: 'paused',
          at: '2026-12-05T12:00:00.000Z',
          fromPlanId: null,
          toPlanId: null,
          amountMinor: null,
          currency: null,
        },
      ],
      (planId) => (planId === 'basic' ? 'Básico' : 'Free'),
    );

    expect(lines.map((line) => line.title)).toEqual(['Pausa', 'Cambio de plan', 'Alta del plan']);
    expect(lines[1].detail).toBe('De Básico a Free');
    expect(lines[2].detail).toBe('Plan Básico');
  });

  it('enmascara la tarjeta y no expone el número completo', () => {
    expect(maskedPaymentMethodLabel(subscription().paymentMethod)).toBe(
      'Visa •••• 4242 · vence 08/29',
    );
    expect(
      maskedPaymentMethodLabel({ brand: 'MASTERCARD', last4: '1111', expMonth: null, expYear: null }),
    ).toBe('Mastercard •••• 1111');
    expect(maskedPaymentMethodLabel(null)).toBeNull();
  });

  it('formatea fechas de cobro y tolera valores vacíos', () => {
    expect(formatBillingDate('2027-01-01T12:00:00.000Z')).toBe('1 de enero de 2027');
    expect(formatBillingDate(null)).toBe('—');
    expect(formatBillingDate('no-es-fecha')).toBe('—');
  });
});
