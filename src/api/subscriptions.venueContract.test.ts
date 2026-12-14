/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  confirmPlanUpgrade,
  fetchVenueCapabilities,
  fetchVenueSubscription,
  quotePlanUpgrade,
  safeCheckoutUrl,
  startSubscription,
  subscriptionKeys,
} from './subscriptions';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

/** Suscripción mínima válida; cada prueba rompe un campo concreto. */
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

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport();
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('suscripción: tolerancia del contrato de la sede', () => {
  it('acepta límites numéricos en texto y completa el período', async () => {
    transport.setHandler(() => ({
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
            status: 'paid',
            paidAt: '',
          },
        ],
        latestCharge: {
          id: 'c1',
          reference: 'ref-1',
          status: 'approved',
          amountMinor: 49900,
        },
      },
    }));

    const subscription = await fetchVenueSubscription('est-1');

    expect(subscription.effectiveLimits).toEqual({
      spaces: 3,
      monthlyBookings: 500,
    });
    // Un período a medias no se inventa.
    expect(subscription.currentPeriod).toBeNull();
    expect(subscription.autoChargeConsent).toEqual({
      granted: false,
      grantedAt: null,
      revokedAt: null,
    });
    expect(subscription.periods).toEqual([
      {
        id: 'p1',
        startsAt: '2026-12-01T00:00:00.000Z',
        endsAt: '2027-01-01T00:00:00.000Z',
        dueAt: '2027-01-01T00:00:00.000Z',
        amountMinor: '49900',
        currency: 'COP',
        status: 'paid',
        paidAt: null,
      },
    ]);
    expect(subscription.latestCharge).toMatchObject({
      amountMinor: '49900',
      currency: 'COP',
      providerStatus: null,
      createdAt: '',
      confirmedAt: null,
    });
  });

  it('descarta períodos y cargos que no cumplen el contrato', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        ...base,
        pendingChange: { planId: 'free' },
        periods: [
          { id: 'p1', startsAt: 'a', endsAt: 'b', amountMinor: '1', status: 'raro' },
          { id: 'p2', startsAt: 'a', endsAt: 'b', amountMinor: 'x', status: 'paid' },
        ],
        latestCharge: { id: 'c1', status: 'approved', amountMinor: '5' },
      },
    }));

    const subscription = await fetchVenueSubscription('est-1');

    expect(subscription.periods).toEqual([]);
    expect(subscription.latestCharge).toBeNull();
    expect(subscription.pendingChange).toBeNull();
  });

  it('rechaza una suscripción que no es objeto', async () => {
    transport.setHandler(() => ({ status: 200, data: ['est-1'] }));

    await expect(fetchVenueSubscription('est-1')).rejects.toMatchObject({
      status: 502,
      code: 'SUBSCRIPTION_CONTRACT_INVALID',
    });
  });
});

describe('capacidades: contrato y permisos', () => {
  it('completa una lista de capacidades ausente con []', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { establishmentId: 'est-1', plan: { id: 'free', name: 'Gratuito' } },
    }));

    const capabilities = await fetchVenueCapabilities('est-1');

    expect(capabilities.capabilities).toEqual([]);
  });

  it('rechaza un plan sin identificador y una sede distinta', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { establishmentId: 'est-1', plan: { id: 'free' } },
    }));
    await expect(fetchVenueCapabilities('est-1')).rejects.toMatchObject({
      code: 'CAPABILITIES_CONTRACT_INVALID',
    });

    transport.setHandler(() => ({
      status: 200,
      data: {
        establishmentId: 'est-2',
        plan: { id: 'free', name: 'Gratuito' },
        capabilities: [],
      },
    }));
    await expect(fetchVenueCapabilities('est-1')).rejects.toMatchObject({
      code: 'CAPABILITIES_VENUE_MISMATCH',
    });
  });
});

describe('checkout y cotización: campos opcionales', () => {
  it('deja vacíos los identificadores que la API no publica', async () => {
    transport.setHandler(() => ({
      status: 201,
      data: {
        reference: 'ref-1',
        amountMinor: '49900',
        checkout: checkout.checkout,
      },
    }));

    const session = await startSubscription('est-1', {
      planId: 'basic',
      periodicity: 'monthly',
    });

    expect(session).toMatchObject({
      subscriptionId: '',
      chargeId: '',
      currency: 'COP',
      checkout: { sessionId: 'session-1', testMode: false },
    });
  });

  it('rechaza una sesión sin importe de referencia', async () => {
    transport.setHandler(() => ({
      status: 201,
      data: { ...checkout, amountMinor: null },
    }));

    await expect(confirmPlanUpgrade('est-1', 'quote-1')).rejects.toMatchObject({
      status: 502,
      code: 'SUBSCRIPTION_CHECKOUT_CONTRACT_INVALID',
    });
  });

  it('no publica período: la sesión nunca hereda fechas de «Mi plan»', async () => {
    // `checkoutView` de la API real devuelve solo subscriptionId, chargeId,
    // reference, amountMinor, currency y checkout.
    transport.setHandler(() => ({ status: 201, data: checkout }));

    const session = await startSubscription('est-1', {
      planId: 'basic',
      periodicity: 'monthly',
    });

    expect(session.period).toBeNull();
    expect(session).not.toHaveProperty('currentPeriod');
    expect(session).toMatchObject({
      reference: 'ref-1',
      amountMinor: '49900',
      currency: 'COP',
      checkout: { sessionId: 'session-1' },
    });
  });

  it('solo toma el período de la sesión cuando la API lo publica completo', async () => {
    transport.setHandler(() => ({
      status: 201,
      data: { ...checkout, period: { startsAt: '2027-01-01T00:00:00.000Z' } },
    }));

    const partial = await startSubscription('est-1', {
      planId: 'basic',
      periodicity: 'monthly',
    });
    // Un período a medias es desconocido: no se completa con otra lectura.
    expect(partial.period).toBeNull();

    transport.setHandler(() => ({
      status: 201,
      data: {
        ...checkout,
        period: {
          startsAt: '2027-01-01T00:00:00.000Z',
          endsAt: '2027-02-01T00:00:00.000Z',
        },
      },
    }));

    const full = await startSubscription('est-1', {
      planId: 'basic',
      periodicity: 'monthly',
    });
    expect(full.period).toEqual({
      startsAt: '2027-01-01T00:00:00.000Z',
      endsAt: '2027-02-01T00:00:00.000Z',
    });
  });

  it('completa la cotización y rechaza la que no es objeto', async () => {
    transport.setHandler(() => ({
      status: 201,
      data: {
        id: 'q1',
        fromPlanId: 'basic',
        toPlanId: 'premium',
        amountMinor: '62500',
      },
    }));

    const quote = await quotePlanUpgrade('est-1', 'premium');

    expect(quote).toMatchObject({
      currency: 'COP',
      remainingDays: 0,
      periodStart: '',
      periodEnd: '',
      expiresAt: '',
    });

    transport.setHandler(() => ({ status: 201, data: 42 }));
    await expect(quotePlanUpgrade('est-1', 'premium')).rejects.toMatchObject({
      code: 'UPGRADE_QUOTE_CONTRACT_INVALID',
    });
  });

  it('solo acepta URLs http(s) y claves con sede opcional', () => {
    expect(safeCheckoutUrl(null)).toBeNull();
    expect(safeCheckoutUrl('http://')).toBeNull();
    expect(subscriptionKeys.subscription()).toEqual([
      'establishment',
      null,
      'subscription',
    ]);
  });
});
