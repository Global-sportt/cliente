/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchPlanCatalog,
  fetchVenueCapabilities,
  fetchVenueSubscription,
  pauseVenueSubscription,
  requestPlanChange,
  resumeVenueSubscription,
  safeCheckoutUrl,
  startSubscriptionCheckout,
} from './subscriptions';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

const catalogPayload = {
  currency: 'COP',
  plans: [
    {
      id: 'free',
      name: 'Free',
      priceMinor: '0',
      periodicity: 'monthly',
      benefits: [],
    },
    {
      id: 'basic',
      name: 'Básico',
      priceMinor: 4999000,
      periodicity: 'monthly',
      benefits: [{ capability: 'plans.promotions', label: 'Promociones' }],
    },
    {
      id: 'roto',
      name: 'Sin precio',
      periodicity: 'monthly',
    },
  ],
  checkout: { supported: true, consents: { savedCard: true, autoCharge: false } },
};

const subscriptionPayload = {
  id: 'sub-1',
  plan: { id: 'basic', name: 'Básico' },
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
  history: [
    {
      id: 'h1',
      type: 'created',
      at: '2026-11-01T12:00:00.000Z',
      fromPlanId: null,
      toPlanId: 'basic',
      amountMinor: '4999000',
      currency: 'COP',
    },
    { id: 'h2', type: 'raro', at: '2026-11-02T12:00:00.000Z' },
  ],
};

beforeEach(() => {
  vi.stubGlobal('document', { cookie: 'reservas_csrf=csrf-sub' });
  transport = installTransport(() => ({ status: 200, data: catalogPayload }));
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('catálogo público de planes', () => {
  it('pide /public/plans sin sesión y descarta planes incompletos', async () => {
    const catalog = await fetchPlanCatalog();
    const request = transport.requests.at(-1)!;

    expect(request.url).toBe('/public/plans');
    expect(request.method).toBe('get');
    expect(request.headers.get('Authorization')).toBeUndefined();
    expect(catalog.currency).toBe('COP');
    expect(catalog.plans.map((plan) => plan.id)).toEqual(['free', 'basic']);
    expect(catalog.plans[1].priceMinor).toBe('4999000');
    expect(catalog.plans[1].benefits).toEqual([
      { capability: 'plans.promotions', label: 'Promociones' },
    ]);
    expect(catalog.checkout).toEqual({
      supported: true,
      consents: { savedCard: true, autoCharge: false },
    });
  });

  it('nunca habilita el checkout si la API no lo declara', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { currency: 'COP', plans: [], checkout: { consents: { savedCard: true } } },
    }));

    const catalog = await fetchPlanCatalog();

    expect(catalog.checkout.supported).toBe(false);
    expect(catalog.checkout.consents).toEqual({ savedCard: false, autoCharge: false });
  });

  it('rechaza un catálogo sin lista de planes', async () => {
    transport.setHandler(() => ({ status: 200, data: { planes: 'no' } }));

    await expect(fetchPlanCatalog()).rejects.toMatchObject({
      status: 502,
      code: 'PLAN_CATALOG_CONTRACT_INVALID',
    });
  });

  it('propaga el 404 para que la vista diga que aún no hay catálogo', async () => {
    transport.setHandler(() => ({
      status: 404,
      data: { status: 404, code: 'NOT_FOUND', message: 'sin planes' },
    }));

    await expect(fetchPlanCatalog()).rejects.toMatchObject({ status: 404 });
  });
});

describe('contexto de plan de la sede', () => {
  it('lee capacidades del endpoint real y exige la misma sede', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        establishmentId: 'est-1',
        plan: { id: 'free', name: 'Free' },
        capabilities: ['bookings.create', 42],
      },
    }));

    const context = await fetchVenueCapabilities('est-1');

    expect(transport.requests.at(-1)!.url).toBe('/establishments/est-1/capabilities');
    expect(context.plan).toEqual({ id: 'free', name: 'Free' });
    expect(context.capabilities).toEqual(['bookings.create']);
  });

  it('no acepta el plan de otra sede', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { establishmentId: 'est-2', plan: { id: 'free', name: 'Free' }, capabilities: [] },
    }));

    await expect(fetchVenueCapabilities('est-1')).rejects.toMatchObject({
      code: 'CAPABILITIES_VENUE_MISMATCH',
    });
  });
});

describe('suscripción de la sede', () => {
  it('normaliza importe, tarjeta enmascarada e historial válido', async () => {
    transport.setHandler(() => ({ status: 200, data: subscriptionPayload }));

    const subscription = await fetchVenueSubscription('est-1');

    expect(transport.requests.at(-1)!.url).toBe('/establishments/est-1/subscription');
    expect(subscription.planId).toBe('basic');
    expect(subscription.amountMinor).toBe('4999000');
    expect(subscription.paymentMethod).toEqual({
      brand: 'visa',
      last4: '4242',
      expMonth: 8,
      expYear: 2029,
    });
    expect(subscription.history.map((entry) => entry.id)).toEqual(['h1']);
    expect(subscription.consents).toEqual({ savedCard: true, autoCharge: true });
  });

  it('descarta una tarjeta sin últimos cuatro dígitos', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { ...subscriptionPayload, paymentMethod: { brand: 'visa', last4: '42424' } },
    }));

    const subscription = await fetchVenueSubscription('est-1');

    expect(subscription.paymentMethod).toBeNull();
  });

  it('falla si la API omite datos mínimos', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { ...subscriptionPayload, status: 'inventado' },
    }));

    await expect(fetchVenueSubscription('est-1')).rejects.toMatchObject({
      code: 'SUBSCRIPTION_CONTRACT_INVALID',
    });
  });

  it('cambia de plan con POST al endpoint de la sede', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { ...subscriptionPayload, plan: { id: 'premium', name: 'Premium' } },
    }));

    const updated = await requestPlanChange('est-1', 'premium');
    const request = transport.requests.at(-1)!;

    expect(request.url).toBe('/establishments/est-1/subscription/plan');
    expect(request.method).toBe('post');
    expect(request.data).toBe('{"planId":"premium"}');
    expect(updated.planId).toBe('premium');
  });

  it('pausa y reactiva con POST', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { ...subscriptionPayload, status: 'paused' },
    }));
    expect((await pauseVenueSubscription('est-1')).status).toBe('paused');
    expect(transport.requests.at(-1)!.url).toBe('/establishments/est-1/subscription/pause');
    expect(transport.requests.at(-1)!.method).toBe('post');

    transport.setHandler(() => ({
      status: 200,
      data: { ...subscriptionPayload, status: 'active' },
    }));
    expect((await resumeVenueSubscription('est-1')).status).toBe('active');
    expect(transport.requests.at(-1)!.url).toBe('/establishments/est-1/subscription/resume');
  });
});

describe('checkout hospedado de suscripción', () => {
  it('envía solo los consentimientos aceptados y devuelve el enlace', async () => {
    transport.setHandler(() => ({
      status: 201,
      data: { checkoutUrl: 'https://pay.davipay.example/session/abc' },
    }));

    const result = await startSubscriptionCheckout('est-1', {
      planId: 'premium',
      consents: { savedCard: true, autoCharge: false },
    });
    const request = transport.requests.at(-1)!;

    expect(request.url).toBe('/establishments/est-1/subscription/checkout');
    expect(request.method).toBe('post');
    expect(request.data).toBe(
      '{"planId":"premium","consents":{"savedCard":true,"autoCharge":false}}',
    );
    expect(result.checkoutUrl).toBe('https://pay.davipay.example/session/abc');
  });

  it('rechaza enlaces que no son http(s) o llevan credenciales', async () => {
    for (const checkoutUrl of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'https://user:pass@pay.example/session',
      '',
      42,
    ]) {
      transport.setHandler(() => ({ status: 201, data: { checkoutUrl } }));
      await expect(
        startSubscriptionCheckout('est-1', {
          planId: 'premium',
          consents: { savedCard: false, autoCharge: false },
        }),
      ).rejects.toMatchObject({ code: 'SUBSCRIPTION_CHECKOUT_URL_INVALID' });
    }
  });

  it('sanea el enlace con la misma regla que usa la vista', () => {
    expect(safeCheckoutUrl('https://pay.example/session')).toBe('https://pay.example/session');
    expect(safeCheckoutUrl('javascript:alert(1)')).toBeNull();
    expect(safeCheckoutUrl('//pay.example/x')).toBe('https://pay.example/x');
    expect(safeCheckoutUrl(null)).toBeNull();
  });
});
