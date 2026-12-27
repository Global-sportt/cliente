/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  confirmPlanUpgrade,
  fetchPlanCatalog,
  fetchPlanDetail,
  fetchPublicPlanCatalog,
  fetchVenueCapabilities,
  fetchVenueSubscription,
  quotePlanUpgrade,
  safeCheckoutUrl,
  schedulePlanDowngrade,
  setRenewalConsent,
  startPendingPayment,
  startSubscription,
} from './subscriptions';
import { installTransport } from './testTransport';
import { ApiError } from './client';

let transport: ReturnType<typeof installTransport>;

/** Catálogo tal como lo publica `GET /subscriptions/plans`. */
const catalogPayload = {
  currency: 'COP',
  periodicities: ['monthly', 'quarterly', 'yearly'],
  plans: [
    {
      id: 'free',
      name: 'Gratuito',
      tier: 0,
      prices: null,
      limits: { spaces: 1, monthlyBookings: 50 },
    },
    {
      id: 'basic',
      name: 'Básico',
      tier: 1,
      prices: { monthly: '49900', quarterly: '134730', yearly: 479040 },
      limits: { spaces: 3, monthlyBookings: 500 },
    },
    // Sin `limits`: la API no lo publica y el plan no se puede comparar.
    { id: 'roto', name: 'Sin límites', tier: 9, prices: null },
  ],
};

/** `SubscriptionView` de una sede activa. */
const subscriptionPayload = {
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
  graceEndsAt: '2027-01-08T12:00:00.000Z',
  autoRenew: true,
  cancelAtPeriodEnd: false,
  autoChargeConsent: {
    granted: true,
    grantedAt: '2026-12-01T12:00:00.000Z',
    revokedAt: null,
  },
  pendingChange: null,
  consents: {
    storedReference: {
      granted: true,
      grantedAt: '2026-12-01T12:00:00.000Z',
      revokedAt: null,
    },
    maskedCardData: {
      granted: false,
      grantedAt: null,
      revokedAt: '2026-12-05T12:00:00.000Z',
    },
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

/** Sesión de pago: la API devuelve el `sessionId` de DaviPay, no una URL. */
const checkoutPayload = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-1',
  amountMinor: '49900',
  currency: 'COP',
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: true,
  },
};

const bodyOf = (data: unknown): unknown =>
  typeof data === 'string' ? JSON.parse(data) : data;

const quotePayload = {
  id: 'quote-1',
  fromPlanId: 'basic',
  toPlanId: 'premium',
  amountMinor: '62500',
  currency: 'COP',
  remainingDays: 21,
  periodStart: '2026-12-01T12:00:00.000Z',
  periodEnd: '2027-01-01T12:00:00.000Z',
  expiresAt: '2026-12-13T13:00:00.000Z',
};

beforeEach(() => {
  // El cliente lee la cookie CSRF de `document`; en node no existe.
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport();
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('fetchPlanCatalog', () => {
  it('lee el catálogo con sesión y conserva el Free sin precio', async () => {
    transport.setHandler(() => ({ status: 200, data: catalogPayload }));

    const catalog = await fetchPlanCatalog();

    expect(transport.requests[0].url).toBe('/subscriptions/plans');
    expect(transport.requests[0].method).toBe('get');
    expect(catalog.currency).toBe('COP');
    expect(catalog.periodicities).toEqual(['monthly', 'quarterly', 'yearly']);
    expect(catalog.plans).toHaveLength(2);
    const free = catalog.plans.find((plan) => plan.id === 'free');
    expect(free?.prices).toBeNull();
    expect(free?.limits).toEqual({ spaces: 1, monthlyBookings: 50 });
    expect(free?.benefits).toEqual([]);
  });

  it('conserva los beneficios cuando el catálogo los publica', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        ...catalogPayload,
        plans: [
          {
            ...catalogPayload.plans[1],
            benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
          },
        ],
      },
    }));

    const catalog = await fetchPlanCatalog();

    expect(catalog.plans[0].benefits).toEqual([
      { capability: 'eventos.gestionar', label: 'Competencias' },
    ]);
  });

  it('acepta precios como número o string y descarta el plan sin límites', async () => {
    transport.setHandler(() => ({ status: 200, data: catalogPayload }));

    const catalog = await fetchPlanCatalog();

    const basic = catalog.plans.find((plan) => plan.id === 'basic');
    expect(basic?.prices).toEqual({
      monthly: '49900',
      quarterly: '134730',
      yearly: '479040',
    });
    expect(catalog.plans.some((plan) => plan.id === 'roto')).toBe(false);
  });

  it('falla con 502 si la API responde un catálogo vacío', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { currency: 'COP', plans: [] },
    }));

    await expect(fetchPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });

  it('falla con 502 si falta la lista de planes', async () => {
    transport.setHandler(() => ({ status: 200, data: { currency: 'COP' } }));

    await expect(fetchPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });

  it('tolera precios incompletos y periodicidades no publicadas', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        plans: [
          {
            id: 'basic',
            name: 'Básico',
            tier: 1,
            prices: { monthly: '49900', quarterly: '' },
            limits: { spaces: 3, monthlyBookings: 500 },
          },
        ],
        periodicities: 'mensual',
        currency: 42,
      },
    }));

    const catalog = await fetchPlanCatalog();

    expect(catalog.currency).toBe('COP');
    expect(catalog.periodicities).toEqual(['monthly', 'quarterly', 'yearly']);
    // Un precio incompleto no se completa a mano: el plan queda sin precios.
    expect(catalog.plans[0].prices).toBeNull();
  });

  it('descarta límites con valores no numéricos', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        plans: [
          { id: 'roto', name: 'Roto', tier: 1, prices: null, limits: { spaces: 'x', monthlyBookings: 1 } },
        ],
      },
    }));

    await expect(fetchPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });
});

describe('fetchPlanDetail', () => {
  it('carga nombre, precio, límites y beneficios del plan', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        id: 'basic',
        name: 'Básico',
        tier: 1,
        prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
        limits: { spaces: 3, monthlyBookings: 500 },
        benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
      },
    }));

    const plan = await fetchPlanDetail('basic');

    expect(transport.requests[0].url).toBe('/subscriptions/plans/basic');
    expect(plan).toMatchObject({
      id: 'basic',
      name: 'Básico',
      limits: { spaces: 3, monthlyBookings: 500 },
      benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
    });
  });

  it('falla con 502 si el detalle no trae límites', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { id: 'basic', name: 'Básico', tier: 1, prices: null },
    }));

    await expect(fetchPlanDetail('basic')).rejects.toMatchObject({ status: 502 });
  });
});

describe('fetchPublicPlanCatalog', () => {
  /** Catálogo tal como lo publica `GET /public/plans` (contrato 2fac467). */
  const publicPayload = {
    currency: 'COP',
    periodicities: ['monthly', 'quarterly', 'yearly'],
    plans: [
      { id: 'free', name: 'Gratuito', prices: null, benefits: [] },
      {
        id: 'basic',
        name: 'Básico',
        prices: { monthly: '49900', quarterly: '134730', yearly: 479040 },
        benefits: [
          { capability: 'eventos.gestionar', label: 'Crear competencias' },
        ],
      },
      { id: 'roto', name: 'Sin nombre de beneficio', prices: null, benefits: [{ capability: 'x' }] },
    ],
  };

  it('pide /public/plans sin sesión y normaliza precios y prestaciones', async () => {
    transport.setHandler(() => ({ status: 200, data: publicPayload }));

    const catalog = await fetchPublicPlanCatalog();

    expect(transport.requests[0].url).toBe('/public/plans');
    expect(transport.requests[0].method).toBe('get');
    expect(catalog.currency).toBe('COP');
    expect(catalog.plans).toHaveLength(3);
    const basic = catalog.plans.find((plan) => plan.id === 'basic');
    expect(basic?.prices).toEqual({
      monthly: '49900',
      quarterly: '134730',
      yearly: '479040',
    });
    expect(basic?.benefits).toEqual([
      { capability: 'eventos.gestionar', label: 'Crear competencias' },
    ]);
    // No se inventan `tier` ni `limits`: el contrato público no los envía.
    expect(basic).not.toHaveProperty('limits');
    expect(basic).not.toHaveProperty('tier');
  });

  it('conserva el Free con precios nulos', async () => {
    transport.setHandler(() => ({ status: 200, data: publicPayload }));

    const catalog = await fetchPublicPlanCatalog();

    expect(catalog.plans.find((plan) => plan.id === 'free')?.prices).toBeNull();
  });

  it('descarta beneficios sin etiqueta', async () => {
    transport.setHandler(() => ({ status: 200, data: publicPayload }));

    const catalog = await fetchPublicPlanCatalog();

    expect(catalog.plans.find((plan) => plan.id === 'roto')?.benefits).toEqual([]);
  });

  it('falla con 502 si la API responde un catálogo vacío', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { currency: 'COP', periodicities: [], plans: [] },
    }));

    await expect(fetchPublicPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });

  it('falla con 502 si falta la lista de planes', async () => {
    transport.setHandler(() => ({ status: 200, data: { currency: 'COP' } }));

    await expect(fetchPublicPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });

  it('tolera entradas y campos inválidos sin inventar la oferta', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        plans: [
          'basura',
          { id: '', name: 'Sin id', prices: null, benefits: [] },
          { id: 'raro', name: 'Raro', prices: { monthly: 'x' }, benefits: 'no' },
          {
            id: 'parcial',
            name: 'Parcial',
            prices: { monthly: '100', quarterly: '250', yearly: '900' },
            benefits: [null, { capability: 'x' }, { label: 'sin capacidad' }],
          },
        ],
        periodicities: ['monthly', 'semanal'],
      },
    }));

    const catalog = await fetchPublicPlanCatalog();

    expect(catalog.currency).toBe('COP');
    expect(catalog.plans.map((plan) => plan.id)).toEqual(['raro', 'parcial']);
    expect(catalog.plans[0].prices).toBeNull();
    expect(catalog.plans[0].benefits).toEqual([]);
    expect(catalog.plans[1].benefits).toEqual([]);
    expect(catalog.periodicities).toEqual(['monthly']);
  });

  it('sin periodicidades publicadas usa las tres soportadas', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { currency: 'COP', plans: [{ id: 'free', name: 'Gratuito', prices: null }] },
    }));

    const catalog = await fetchPublicPlanCatalog();

    expect(catalog.periodicities).toEqual(['monthly', 'quarterly', 'yearly']);
  });

  it('falla con 502 si la respuesta no es un objeto', async () => {
    transport.setHandler(() => ({ status: 200, data: ['planes'] }));

    await expect(fetchPublicPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });
});

describe('fetchVenueSubscription', () => {
  it.each([[true, 'post'], [false, 'delete']] as const)('gestiona el consentimiento del dueño (%s)', async (grant, method) => {
    transport.setHandler(() => ({ status: 200, data: subscriptionPayload }));
    await setRenewalConsent('est-1', grant);
    expect(transport.requests[0]).toMatchObject({
      method, url: '/establishments/est-1/subscription/auto-charge-consent',
    });
  });
  it('normaliza plan efectivo, período, consentimientos y último cargo', async () => {
    transport.setHandler(() => ({ status: 200, data: subscriptionPayload }));

    const subscription = await fetchVenueSubscription('est-1');

    expect(transport.requests[0].url).toBe('/establishments/est-1/subscription');
    expect(subscription.status).toBe('active');
    expect(subscription.effectivePlanId).toBe('basic');
    expect(subscription.currentPeriod?.endsAt).toBe('2027-01-01T12:00:00.000Z');
    expect(subscription.graceEndsAt).toBe('2027-01-08T12:00:00.000Z');
    expect(subscription.consents.maskedCardData.revokedAt).toBe(
      '2026-12-05T12:00:00.000Z',
    );
    expect(subscription.periods).toHaveLength(1);
    expect(subscription.latestCharge?.status).toBe('approved');
  });

  it('acepta una sede que nunca contrató (`status: none`)', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        ...subscriptionPayload,
        status: 'none',
        planId: 'free',
        planName: 'Gratuito',
        effectivePlanId: 'free',
        effectivePlanName: 'Gratuito',
        effectiveLimits: { spaces: 1, monthlyBookings: 50 },
        periodicity: null,
        priceMinor: null,
        currentPeriod: null,
        nextChargeAt: null,
        periods: [],
        latestCharge: null,
      },
    }));

    const subscription = await fetchVenueSubscription('est-1');

    expect(subscription.status).toBe('none');
    expect(subscription.priceMinor).toBeNull();
    expect(subscription.currentPeriod).toBeNull();
  });

  it('rechaza la suscripción de otra sede', async () => {
    transport.setHandler(() => ({ status: 200, data: subscriptionPayload }));

    await expect(fetchVenueSubscription('est-2')).rejects.toMatchObject({
      status: 502,
      code: 'SUBSCRIPTION_VENUE_MISMATCH',
    });
  });

  it('rechaza un estado de suscripción desconocido', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { ...subscriptionPayload, status: 'trialing' },
    }));

    await expect(fetchVenueSubscription('est-1')).rejects.toMatchObject({
      status: 502,
    });
  });
});

describe('contratación', () => {
  it('crea la suscripción con plan y periodicidad y devuelve la sesión', async () => {
    transport.setHandler(() => ({ status: 201, data: checkoutPayload }));

    const checkout = await startSubscription('est-1', {
      planId: 'basic',
      periodicity: 'quarterly',
    });

    expect(transport.requests[0].url).toBe('/establishments/est-1/subscription');
    expect(transport.requests[0].method).toBe('post');
    expect(bodyOf(transport.requests[0].data)).toEqual({
      planId: 'basic',
      periodicity: 'quarterly',
    });
    expect(checkout.checkout.sessionId).toBe('session-1');
    expect(checkout.checkout.testMode).toBe(true);
    expect(checkout.amountMinor).toBe('49900');
  });

  it('un 403 del alta llega como ApiError con su estado', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: { code: 'PLAN_NOT_AVAILABLE', message: 'El plan no está disponible.' },
    }));

    const failure = startSubscription('est-1', {
      planId: 'basic',
      periodicity: 'monthly',
    });

    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({
      status: 403,
      code: 'PLAN_NOT_AVAILABLE',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('un timeout del alta llega como ApiError con status 0 y code TIMEOUT', async () => {
    transport.setHandler(() => ({ error: 'timeout' }));

    const failure = startSubscription('est-1', {
      planId: 'basic',
      periodicity: 'monthly',
    });

    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({ status: 0, code: 'TIMEOUT' });
    expect(transport.requests).toHaveLength(1);
  });

  it('no acepta una sesión sin `sessionId`: no se finge una compra', async () => {
    transport.setHandler(() => ({
      status: 201,
      data: {
        ...checkoutPayload,
        checkout: { checkoutScriptUrl: 'https://gateway.test/checkout.js' },
      },
    }));

    await expect(
      startSubscription('est-1', { planId: 'basic', periodicity: 'monthly' }),
    ).rejects.toMatchObject({ status: 502 });
  });

  it('no acepta un script de checkout que no sea http(s)', async () => {
    transport.setHandler(() => ({
      status: 201,
      data: {
        ...checkoutPayload,
        checkout: {
          ...checkoutPayload.checkout,
          checkoutScriptUrl: 'javascript:alert(1)',
        },
      },
    }));

    await expect(
      startSubscription('est-1', { planId: 'basic', periodicity: 'monthly' }),
    ).rejects.toMatchObject({ status: 502 });
  });

  it('reutiliza la sesión del período pendiente', async () => {
    transport.setHandler(() => ({ status: 201, data: checkoutPayload }));

    const checkout = await startPendingPayment('est-1');

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/subscription/payment-session',
    );
    expect(checkout.reference).toBe('ref-1');
  });

  it('cotiza el ascenso sin cobrar', async () => {
    transport.setHandler(() => ({ status: 201, data: quotePayload }));

    const quote = await quotePlanUpgrade('est-1', 'premium');

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/subscription/upgrade-quote',
    );
    expect(bodyOf(transport.requests[0].data)).toEqual({
      planId: 'premium',
    });
    expect(quote.amountMinor).toBe('62500');
    expect(quote.remainingDays).toBe(21);
  });

  it('confirma el ascenso con `confirmed: true` y devuelve la sesión', async () => {
    transport.setHandler(() => ({ status: 201, data: checkoutPayload }));

    await confirmPlanUpgrade('est-1', 'quote-1');

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/subscription/upgrade',
    );
    expect(bodyOf(transport.requests[0].data)).toEqual({
      quoteId: 'quote-1',
      confirmed: true,
    });
  });

  it('programa el descenso y devuelve el cambio pendiente', async () => {
    transport.setHandler(() => ({
      status: 201,
      data: {
        ...subscriptionPayload,
        pendingChange: {
          planId: 'free',
          effectiveAt: '2027-01-01T12:00:00.000Z',
        },
        cancelAtPeriodEnd: true,
      },
    }));

    const updated = await schedulePlanDowngrade('est-1', 'free');

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/subscription/downgrade',
    );
    expect(bodyOf(transport.requests[0].data)).toEqual({
      planId: 'free',
    });
    expect(updated.pendingChange).toEqual({
      planId: 'free',
      effectiveAt: '2027-01-01T12:00:00.000Z',
    });
    expect(updated.cancelAtPeriodEnd).toBe(true);
  });
});

describe('fetchVenueCapabilities', () => {
  it('lee el plan efectivo y las capacidades de la sede', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        establishmentId: 'est-1',
        plan: { id: 'premium', name: 'Premium' },
        capabilities: ['noticias.crear', 42],
      },
    }));

    const capabilities = await fetchVenueCapabilities('est-1');

    expect(transport.requests[0].url).toBe('/establishments/est-1/capabilities');
    expect(capabilities.plan).toEqual({ id: 'premium', name: 'Premium' });
    expect(capabilities.capabilities).toEqual(['noticias.crear']);
  });
});

describe('safeCheckoutUrl', () => {
  it('acepta http(s) y descarta esquemas ejecutables o credenciales', () => {
    expect(safeCheckoutUrl('https://gateway.test/checkout.js')).toBe(
      'https://gateway.test/checkout.js',
    );
    expect(safeCheckoutUrl('javascript:alert(1)')).toBeNull();
    expect(safeCheckoutUrl('data:text/html,hola')).toBeNull();
    expect(safeCheckoutUrl('https://user:pass@gateway.test/x')).toBeNull();
    expect(safeCheckoutUrl('')).toBeNull();
  });
});
