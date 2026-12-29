/** @vitest-environment node */
import {
  sampleData,
  makePaidStatus,
  mockEstablishmentId,
  makeRaroStatus,
  makeHttp200Response,
  makeHttp200EstablishmentId,
  makeHttp200EstablishmentId2,
  makeHttp200EstablishmentId3,
  makeHttp201Reference,
  makeStartSubscription,
  makeHttp201Response,
  mockQuoteId,
  makeHttp201Checkout,
  makeHttp201Response2,
  makeHttp201Response3,
  makeHttp201Id,
  makeHttp201Response4,
  mockSafeCheckoutUrl,
} from './mocks/subscriptions.venueContract.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  confirmPlanUpgrade,
  fetchVenueCapabilities,
  fetchVenueSubscription,
  quotePlanUpgrade,
  safeCheckoutUrl,
  startSubscription,
  subscriptionKeys,
} from '../../src/api/subscriptions';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

/** Suscripción mínima válida; cada prueba rompe un campo concreto. */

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
    transport.setHandler(() => (makePaidStatus()));

    const subscription = await fetchVenueSubscription(mockEstablishmentId);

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
    transport.setHandler(() => (makeRaroStatus()));

    const subscription = await fetchVenueSubscription(mockEstablishmentId);

    expect(subscription.periods).toEqual([]);
    expect(subscription.latestCharge).toBeNull();
    expect(subscription.pendingChange).toBeNull();
  });

  it('rechaza una suscripción que no es objeto', async () => {
    transport.setHandler(() => (makeHttp200Response()));

    await expect(fetchVenueSubscription(mockEstablishmentId)).rejects.toMatchObject({
      status: 502,
      code: 'SUBSCRIPTION_CONTRACT_INVALID',
    });
  });
});

describe('capacidades: contrato y permisos', () => {
  it('completa una lista de capacidades ausente con []', async () => {
    transport.setHandler(() => (makeHttp200EstablishmentId()));

    const capabilities = await fetchVenueCapabilities(mockEstablishmentId);

    expect(capabilities.capabilities).toEqual([]);
  });

  it('rechaza un plan sin identificador y una sede distinta', async () => {
    transport.setHandler(() => (makeHttp200EstablishmentId2()));
    await expect(fetchVenueCapabilities(mockEstablishmentId)).rejects.toMatchObject({
      code: 'CAPABILITIES_CONTRACT_INVALID',
    });

    transport.setHandler(() => (makeHttp200EstablishmentId3()));
    await expect(fetchVenueCapabilities(mockEstablishmentId)).rejects.toMatchObject({
      code: 'CAPABILITIES_VENUE_MISMATCH',
    });
  });
});

describe('checkout y cotización: campos opcionales', () => {
  it('deja vacíos los identificadores que la API no publica', async () => {
    transport.setHandler(() => (makeHttp201Reference()));

    const session = await startSubscription(mockEstablishmentId, makeStartSubscription());

    expect(session).toMatchObject({
      subscriptionId: '',
      chargeId: '',
      currency: 'COP',
      checkout: { sessionId: 'session-1', testMode: false },
    });
  });

  it('rechaza una sesión sin importe de referencia', async () => {
    transport.setHandler(() => (makeHttp201Response()));

    await expect(confirmPlanUpgrade(mockEstablishmentId, mockQuoteId)).rejects.toMatchObject({
      status: 502,
      code: 'SUBSCRIPTION_CHECKOUT_CONTRACT_INVALID',
    });
  });

  it('no publica período: la sesión nunca hereda fechas de «Mi plan»', async () => {
    // `checkoutView` de la API real devuelve solo subscriptionId, chargeId,
    // reference, amountMinor, currency y checkout.
    transport.setHandler(() => (makeHttp201Checkout()));

    const session = await startSubscription(mockEstablishmentId, makeStartSubscription());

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
    transport.setHandler(() => (makeHttp201Response2()));

    const partial = await startSubscription(mockEstablishmentId, makeStartSubscription());
    // Un período a medias es desconocido: no se completa con otra lectura.
    expect(partial.period).toBeNull();

    transport.setHandler(() => (makeHttp201Response3()));

    const full = await startSubscription(mockEstablishmentId, makeStartSubscription());
    expect(full.period).toEqual({
      startsAt: '2027-01-01T00:00:00.000Z',
      endsAt: '2027-02-01T00:00:00.000Z',
    });
  });

  it('completa la cotización y rechaza la que no es objeto', async () => {
    transport.setHandler(() => (makeHttp201Id()));

    const quote = await quotePlanUpgrade(mockEstablishmentId, sampleData.premium);

    expect(quote).toMatchObject({
      currency: 'COP',
      remainingDays: 0,
      periodStart: '',
      periodEnd: '',
      expiresAt: '',
    });

    transport.setHandler(() => (makeHttp201Response4()));
    await expect(quotePlanUpgrade(mockEstablishmentId, sampleData.premium)).rejects.toMatchObject({
      code: 'UPGRADE_QUOTE_CONTRACT_INVALID',
    });
  });

  it('solo acepta URLs http(s) y claves con sede opcional', () => {
    expect(safeCheckoutUrl(null)).toBeNull();
    expect(safeCheckoutUrl(mockSafeCheckoutUrl)).toBeNull();
    expect(subscriptionKeys.subscription()).toEqual([
      'establishment',
      null,
      'subscription',
    ]);
  });
});
