/** @vitest-environment node */
import {
  sampleData,
  catalogPayload,
  makeHttp200CatalogPayload,
  makeBenefits,
  makeHttp200Currency,
  makeHttp200Currency2,
  makeHttp200Plans,
  makeHttp200Plans2,
  makeHttp200Id,
  mockFetchPlanDetail,
  makeHttp200Id2,
  makePublicPayload,
  makeHttp200Currency3,
  makeHttp200Plans3,
  makeHttp200Currency4,
  makeHttp200Response,
  makeCases,
  makeHttp200SubscriptionPayload,
  mockEstablishmentId,
  makeNoneStatus,
  mockEstablishmentId2,
  makeTrialingStatus,
  makeHttp201CheckoutPayload,
  makeStartSubscription,
  makePlanNotAvailableError,
  makeStartSubscription2,
  makeTimeoutError,
  makeHttp201Response,
  makeStartSubscription3,
  makeHttp201Response2,
  makeHttp201QuotePayload,
  mockQuoteId,
  makeHttp201Response3,
  makeHttp200EstablishmentId,
  mockSafeCheckoutUrl,
  mockEmail,
} from './mocks/subscriptions.mock';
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
} from '../../src/api/subscriptions';
import { installTransport } from './mocks/testTransport.mock';
import { ApiError } from '../../src/api/client';

let transport: ReturnType<typeof installTransport>;

/** Catálogo tal como lo publica `GET /subscriptions/plans`. */

/** `SubscriptionView` de una sede activa. */

/** Sesión de pago: la API devuelve el `sessionId` de DaviPay, no una URL. */

const bodyOf = (data: unknown): unknown =>
  typeof data === 'string' ? JSON.parse(data) : data;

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
    transport.setHandler(() => (makeHttp200CatalogPayload()));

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
            benefits: makeBenefits(),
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
    transport.setHandler(() => (makeHttp200CatalogPayload()));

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
    transport.setHandler(() => (makeHttp200Currency()));

    await expect(fetchPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });

  it('falla con 502 si falta la lista de planes', async () => {
    transport.setHandler(() => (makeHttp200Currency2()));

    await expect(fetchPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });

  it('tolera precios incompletos y periodicidades no publicadas', async () => {
    transport.setHandler(() => (makeHttp200Plans()));

    const catalog = await fetchPlanCatalog();

    expect(catalog.currency).toBe('COP');
    expect(catalog.periodicities).toEqual(['monthly', 'quarterly', 'yearly']);
    // Un precio incompleto no se completa a mano: el plan queda sin precios.
    expect(catalog.plans[0].prices).toBeNull();
  });

  it('descarta límites con valores no numéricos', async () => {
    transport.setHandler(() => (makeHttp200Plans2()));

    await expect(fetchPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });
});

describe('fetchPlanDetail', () => {
  it('carga nombre, precio, límites y beneficios del plan', async () => {
    transport.setHandler(() => (makeHttp200Id()));

    const plan = await fetchPlanDetail(mockFetchPlanDetail);

    expect(transport.requests[0].url).toBe('/subscriptions/plans/basic');
    expect(plan).toMatchObject({
      id: 'basic',
      name: 'Básico',
      limits: { spaces: 3, monthlyBookings: 500 },
      benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
    });
  });

  it('falla con 502 si el detalle no trae límites', async () => {
    transport.setHandler(() => (makeHttp200Id2()));

    await expect(fetchPlanDetail(mockFetchPlanDetail)).rejects.toMatchObject({ status: 502 });
  });
});

describe('fetchPublicPlanCatalog', () => {
  /** Catálogo tal como lo publica `GET /public/plans` (contrato 2fac467). */
  const publicPayload = makePublicPayload();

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
    transport.setHandler(() => (makeHttp200Currency3()));

    await expect(fetchPublicPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });

  it('falla con 502 si falta la lista de planes', async () => {
    transport.setHandler(() => (makeHttp200Currency2()));

    await expect(fetchPublicPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });

  it('tolera entradas y campos inválidos sin inventar la oferta', async () => {
    transport.setHandler(() => (makeHttp200Plans3()));

    const catalog = await fetchPublicPlanCatalog();

    expect(catalog.currency).toBe('COP');
    expect(catalog.plans.map((plan) => plan.id)).toEqual(['raro', 'parcial']);
    expect(catalog.plans[0].prices).toBeNull();
    expect(catalog.plans[0].benefits).toEqual([]);
    expect(catalog.plans[1].benefits).toEqual([]);
    expect(catalog.periodicities).toEqual(['monthly']);
  });

  it('sin periodicidades publicadas usa las tres soportadas', async () => {
    transport.setHandler(() => (makeHttp200Currency4()));

    const catalog = await fetchPublicPlanCatalog();

    expect(catalog.periodicities).toEqual(['monthly', 'quarterly', 'yearly']);
  });

  it('falla con 502 si la respuesta no es un objeto', async () => {
    transport.setHandler(() => (makeHttp200Response()));

    await expect(fetchPublicPlanCatalog()).rejects.toMatchObject({ status: 502 });
  });
});

describe('fetchVenueSubscription', () => {
  it.each(makeCases())('gestiona el consentimiento del dueño (%s)', async (grant, method) => {
    transport.setHandler(() => (makeHttp200SubscriptionPayload()));
    await setRenewalConsent(mockEstablishmentId, grant);
    expect(transport.requests[0]).toMatchObject({
      method, url: '/establishments/est-1/subscription/auto-charge-consent',
    });
  });
  it('normaliza plan efectivo, período, consentimientos y último cargo', async () => {
    transport.setHandler(() => (makeHttp200SubscriptionPayload()));

    const subscription = await fetchVenueSubscription(mockEstablishmentId);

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
    transport.setHandler(() => (makeNoneStatus()));

    const subscription = await fetchVenueSubscription(mockEstablishmentId);

    expect(subscription.status).toBe('none');
    expect(subscription.priceMinor).toBeNull();
    expect(subscription.currentPeriod).toBeNull();
  });

  it('rechaza la suscripción de otra sede', async () => {
    transport.setHandler(() => (makeHttp200SubscriptionPayload()));

    await expect(fetchVenueSubscription(mockEstablishmentId2)).rejects.toMatchObject({
      status: 502,
      code: 'SUBSCRIPTION_VENUE_MISMATCH',
    });
  });

  it('rechaza un estado de suscripción desconocido', async () => {
    transport.setHandler(() => (makeTrialingStatus()));

    await expect(fetchVenueSubscription(mockEstablishmentId)).rejects.toMatchObject({
      status: 502,
    });
  });
});

describe('contratación', () => {
  it('crea la suscripción con plan y periodicidad y devuelve la sesión', async () => {
    transport.setHandler(() => (makeHttp201CheckoutPayload()));

    const checkout = await startSubscription(mockEstablishmentId, makeStartSubscription());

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
    transport.setHandler(() => (makePlanNotAvailableError()));

    const failure = startSubscription(mockEstablishmentId, makeStartSubscription2());

    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({
      status: 403,
      code: 'PLAN_NOT_AVAILABLE',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('un timeout del alta llega como ApiError con status 0 y code TIMEOUT', async () => {
    transport.setHandler(() => (makeTimeoutError()));

    const failure = startSubscription(mockEstablishmentId, makeStartSubscription2());

    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({ status: 0, code: 'TIMEOUT' });
    expect(transport.requests).toHaveLength(1);
  });

  it('no acepta una sesión sin `sessionId`: no se finge una compra', async () => {
    transport.setHandler(() => (makeHttp201Response()));

    await expect(
      startSubscription(mockEstablishmentId, makeStartSubscription3()),
    ).rejects.toMatchObject({ status: 502 });
  });

  it('no acepta un script de checkout que no sea http(s)', async () => {
    transport.setHandler(() => (makeHttp201Response2()));

    await expect(
      startSubscription(mockEstablishmentId, makeStartSubscription3()),
    ).rejects.toMatchObject({ status: 502 });
  });

  it('reutiliza la sesión del período pendiente', async () => {
    transport.setHandler(() => (makeHttp201CheckoutPayload()));

    const checkout = await startPendingPayment(mockEstablishmentId);

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/subscription/payment-session',
    );
    expect(checkout.reference).toBe('ref-1');
  });

  it('cotiza el ascenso sin cobrar', async () => {
    transport.setHandler(() => (makeHttp201QuotePayload()));

    const quote = await quotePlanUpgrade(mockEstablishmentId, sampleData.premium);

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
    transport.setHandler(() => (makeHttp201CheckoutPayload()));

    await confirmPlanUpgrade(mockEstablishmentId, mockQuoteId);

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/subscription/upgrade',
    );
    expect(bodyOf(transport.requests[0].data)).toEqual({
      quoteId: 'quote-1',
      confirmed: true,
    });
  });

  it('programa el descenso y devuelve el cambio pendiente', async () => {
    transport.setHandler(() => (makeHttp201Response3()));

    const updated = await schedulePlanDowngrade(mockEstablishmentId, sampleData.free);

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
    transport.setHandler(() => (makeHttp200EstablishmentId()));

    const capabilities = await fetchVenueCapabilities(mockEstablishmentId);

    expect(transport.requests[0].url).toBe('/establishments/est-1/capabilities');
    expect(capabilities.plan).toEqual({ id: 'premium', name: 'Premium' });
    expect(capabilities.capabilities).toEqual(['noticias.crear']);
  });
});

describe('safeCheckoutUrl', () => {
  it('acepta http(s) y descarta esquemas ejecutables o credenciales', () => {
    expect(safeCheckoutUrl(mockSafeCheckoutUrl)).toBe(
      'https://gateway.test/checkout.js',
    );
    expect(safeCheckoutUrl(sampleData.safeCheckoutUrlInput)).toBeNull();
    expect(safeCheckoutUrl(sampleData.dataTextHtmlHola)).toBeNull();
    expect(safeCheckoutUrl(mockEmail)).toBeNull();
    expect(safeCheckoutUrl(sampleData.emptyText)).toBeNull();
  });
});
