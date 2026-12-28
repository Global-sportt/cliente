import {
  sampleData,
  session,
  mockCode,
  makeStartsAt,
  makeSessionPeriodKey,
  makeSessionPeriodKey2,
  makeCurrentPeriod,
  makeCheckoutFingerprint,
  makeCheckoutFingerprint2,
  makeCheckoutFingerprint3,
  mockEndsAt,
  mockWithPeriod,
  makeCheckoutFingerprint4,
  makeCheckoutFingerprint5,
  mockPeriodKeyLabel,
} from './mocks/subscriptionCheckout.mock';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/client';
import type { SubscriptionCheckout } from '../../src/api/subscriptions';
import {
  chargeOutcomeUncertain,
  checkoutFingerprint,
  classifyPendingPayment,
  periodKeyLabel,
  sessionPeriodKey,
} from '../../src/lib/subscriptionCheckout';

/** Sesión como la publica `checkoutView`: sin período. */

const apiError = (status: number) =>
  new ApiError(status, { status, code: mockCode, message: sampleData.message });

describe('sessionPeriodKey', () => {
  it('es desconocido cuando la sesión no publica período', () => {
    expect(sessionPeriodKey(session)).toBeNull();
    expect(sessionPeriodKey({ period: undefined })).toBeNull();
    expect(sessionPeriodKey(null)).toBeNull();
  });

  it('no completa un período a medias con otra lectura', () => {
    expect(sessionPeriodKey({ period: makeStartsAt() as never })).toBeNull();
    expect(sessionPeriodKey(makeSessionPeriodKey())).toBeNull();
  });

  it('usa el período de la propia sesión cuando viene completo', () => {
    expect(
      sessionPeriodKey(makeSessionPeriodKey2()),
    ).toBe('2027-01-01T00:00:00.000Z/2027-02-01T00:00:00.000Z');
  });
});

describe('checkoutFingerprint', () => {
  it('toma solo los datos de la sesión y nunca fechas de otra consulta', () => {
    const fingerprint = checkoutFingerprint(makeCurrentPeriod() as SubscriptionCheckout);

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
      classifyPendingPayment(previous, checkoutFingerprint(makeCheckoutFingerprint())),
    ).toBe('changed');
    expect(
      classifyPendingPayment(previous, checkoutFingerprint(makeCheckoutFingerprint2())),
    ).toBe('changed');
    expect(
      classifyPendingPayment(previous, checkoutFingerprint(makeCheckoutFingerprint3())),
    ).toBe('changed');
  });

  it('marca el cambio de período solo si ambas sesiones lo publican', () => {
    const withPeriod = (startsAt: string) =>
      checkoutFingerprint({ ...session, period: { startsAt, endsAt: mockEndsAt } });

    expect(classifyPendingPayment(withPeriod(mockWithPeriod), withPeriod(mockWithPeriod))).toBe('same');
    expect(classifyPendingPayment(withPeriod(mockWithPeriod), withPeriod(mockEndsAt))).toBe(
      'changed',
    );
    // Sin período en una de las dos no se inventa una diferencia.
    expect(classifyPendingPayment(previous, withPeriod(mockEndsAt))).toBe('same');
  });

  it('no puede comparar sin referencia, importe o sesión anterior', () => {
    expect(classifyPendingPayment(null, previous)).toBe('unknown');
    expect(
      classifyPendingPayment(previous, checkoutFingerprint(makeCheckoutFingerprint4())),
    ).toBe('unknown');
    expect(
      classifyPendingPayment(checkoutFingerprint(makeCheckoutFingerprint5()), previous),
    ).toBe('unknown');
  });
});

describe('chargeOutcomeUncertain', () => {
  it('un 4xx es la negativa legítima del contrato', () => {
    expect(chargeOutcomeUncertain(apiError(sampleData.apiErrorValue))).toBe(false);
    expect(chargeOutcomeUncertain(apiError(sampleData.apiErrorValue2))).toBe(false);
    expect(chargeOutcomeUncertain(apiError(sampleData.apiErrorValue3))).toBe(false);
  });

  it('sin respuesta o con 5xx el cargo pudo registrarse', () => {
    expect(chargeOutcomeUncertain(apiError(sampleData.zero))).toBe(true);
    expect(chargeOutcomeUncertain(apiError(sampleData.apiErrorValue4))).toBe(true);
    expect(chargeOutcomeUncertain(apiError(sampleData.apiErrorValue5))).toBe(true);
    expect(chargeOutcomeUncertain(new Error('timeout'))).toBe(true);
    expect(chargeOutcomeUncertain(undefined)).toBe(true);
  });
});

describe('periodKeyLabel', () => {
  it('dice que el período no está confirmado en vez de inventarlo', () => {
    expect(periodKeyLabel(null)).toBe('período sin confirmar');
    expect(periodKeyLabel(sampleData.emptyText)).toBe('período sin confirmar');
  });

  it('etiqueta el período real y deja tal cual lo ilegible', () => {
    expect(periodKeyLabel(mockPeriodKeyLabel)).toBe(
      '2027-01-01 – 2027-02-01',
    );
    expect(periodKeyLabel(mockWithPeriod)).toBe('2027-01-01');
  });
});
