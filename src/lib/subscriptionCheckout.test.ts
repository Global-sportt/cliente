import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import type { SubscriptionCheckout } from '../api/subscriptions';
import {
  chargeOutcomeUncertain,
  checkoutFingerprint,
  classifyPendingPayment,
  periodKeyLabel,
  sessionPeriodKey,
} from './subscriptionCheckout';

/** Sesión como la publica `checkoutView`: sin período. */
const session: SubscriptionCheckout = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-1',
  amountMinor: '49900',
  currency: 'COP',
  period: null,
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: true,
  },
};

const apiError = (status: number) =>
  new ApiError(status, { status, code: 'X', message: 'fallo del proveedor' });

describe('sessionPeriodKey', () => {
  it('es desconocido cuando la sesión no publica período', () => {
    expect(sessionPeriodKey(session)).toBeNull();
    expect(sessionPeriodKey({ period: undefined })).toBeNull();
    expect(sessionPeriodKey(null)).toBeNull();
  });

  it('no completa un período a medias con otra lectura', () => {
    expect(sessionPeriodKey({ period: { startsAt: '2027-01-01T00:00:00.000Z' } as never })).toBeNull();
    expect(sessionPeriodKey({ period: { startsAt: ' ', endsAt: '2027-02-01' } })).toBeNull();
  });

  it('usa el período de la propia sesión cuando viene completo', () => {
    expect(
      sessionPeriodKey({
        period: {
          startsAt: '2027-01-01T00:00:00.000Z',
          endsAt: '2027-02-01T00:00:00.000Z',
        },
      }),
    ).toBe('2027-01-01T00:00:00.000Z/2027-02-01T00:00:00.000Z');
  });
});

describe('checkoutFingerprint', () => {
  it('toma solo los datos de la sesión y nunca fechas de otra consulta', () => {
    const fingerprint = checkoutFingerprint({
      ...session,
      // Aunque un objeto ajeno traiga fechas, no son de esta sesión.
      currentPeriod: { startsAt: '2026-12-01', endsAt: '2027-01-01' },
    } as SubscriptionCheckout);

    expect(fingerprint).toEqual({
      reference: 'ref-1',
      amountMinor: '49900',
      currency: 'COP',
      period: null,
    });
  });
});

describe('classifyPendingPayment', () => {
  const previous = checkoutFingerprint(session);

  it('reconoce el mismo pago aunque la API no publique el período', () => {
    expect(classifyPendingPayment(previous, checkoutFingerprint({ ...session }))).toBe('same');
  });

  it('marca el cambio de referencia, importe o moneda', () => {
    expect(
      classifyPendingPayment(previous, checkoutFingerprint({ ...session, reference: 'ref-2' })),
    ).toBe('changed');
    expect(
      classifyPendingPayment(previous, checkoutFingerprint({ ...session, amountMinor: '19900' })),
    ).toBe('changed');
    expect(
      classifyPendingPayment(previous, checkoutFingerprint({ ...session, currency: 'USD' })),
    ).toBe('changed');
  });

  it('marca el cambio de período solo si ambas sesiones lo publican', () => {
    const withPeriod = (startsAt: string) =>
      checkoutFingerprint({ ...session, period: { startsAt, endsAt: '2027-02-01' } });

    expect(classifyPendingPayment(withPeriod('2027-01-01'), withPeriod('2027-01-01'))).toBe('same');
    expect(classifyPendingPayment(withPeriod('2027-01-01'), withPeriod('2027-02-01'))).toBe(
      'changed',
    );
    // Sin período en una de las dos no se inventa una diferencia.
    expect(classifyPendingPayment(previous, withPeriod('2027-02-01'))).toBe('same');
  });

  it('no puede comparar sin referencia, importe o sesión anterior', () => {
    expect(classifyPendingPayment(null, previous)).toBe('unknown');
    expect(
      classifyPendingPayment(previous, checkoutFingerprint({ ...session, reference: '' })),
    ).toBe('unknown');
    expect(
      classifyPendingPayment(checkoutFingerprint({ ...session, amountMinor: '' }), previous),
    ).toBe('unknown');
  });
});

describe('chargeOutcomeUncertain', () => {
  it('un 4xx es la negativa legítima del contrato', () => {
    expect(chargeOutcomeUncertain(apiError(400))).toBe(false);
    expect(chargeOutcomeUncertain(apiError(404))).toBe(false);
    expect(chargeOutcomeUncertain(apiError(409))).toBe(false);
  });

  it('sin respuesta o con 5xx el cargo pudo registrarse', () => {
    expect(chargeOutcomeUncertain(apiError(0))).toBe(true);
    expect(chargeOutcomeUncertain(apiError(500))).toBe(true);
    expect(chargeOutcomeUncertain(apiError(502))).toBe(true);
    expect(chargeOutcomeUncertain(new Error('timeout'))).toBe(true);
    expect(chargeOutcomeUncertain(undefined)).toBe(true);
  });
});

describe('periodKeyLabel', () => {
  it('dice que el período no está confirmado en vez de inventarlo', () => {
    expect(periodKeyLabel(null)).toBe('período sin confirmar');
    expect(periodKeyLabel('')).toBe('período sin confirmar');
  });

  it('etiqueta el período real y deja tal cual lo ilegible', () => {
    expect(periodKeyLabel('2027-01-01T00:00:00.000Z/2027-02-01T00:00:00.000Z')).toBe(
      '2027-01-01 – 2027-02-01',
    );
    expect(periodKeyLabel('2027-01-01')).toBe('2027-01-01');
  });
});
