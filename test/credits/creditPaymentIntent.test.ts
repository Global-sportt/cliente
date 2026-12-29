import {
  INTENT,
  mockPaymentIntentKey,
  mockPaymentIntentKey2,
  makePaymentIntentKey,
  makePaymentIntentKey2,
  makePaymentIntentKey3,
  mockPaymentIntentKey3,
  mockPaymentIntentKey4,
  makePaymentIntentSignature,
} from './mocks/creditPaymentIntent.mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  forgetPaymentIntent,
  paymentIntentCount,
  paymentIntentKey,
  paymentIntentSignature,
  resetPaymentIntents,
} from '../../src/credits/creditPaymentIntent';

describe('intenciones de abono', () => {
  beforeEach(resetPaymentIntents);

  it('reutiliza la clave de la misma intención bajo la misma cuenta y sede', () => {
    const first = paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey2, INTENT);
    // El panel se desmontó y se volvió a abrir: no queda estado de componente.
    expect(paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey2, INTENT)).toBe(first);
    expect(paymentIntentCount()).toBe(1);
  });

  it('abre una intención nueva al cambiar monto, método o nota', () => {
    const first = paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey2, INTENT);
    expect(paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey2, makePaymentIntentKey())).not.toBe(first);
    expect(paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey2, makePaymentIntentKey2())).not.toBe(first);
    expect(paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey2, makePaymentIntentKey3())).not.toBe(first);
  });

  it('separa cuentas y sedes distintas', () => {
    const first = paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey2, INTENT);
    expect(paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey3, INTENT)).not.toBe(first);
    expect(paymentIntentKey(mockPaymentIntentKey4, mockPaymentIntentKey2, INTENT)).not.toBe(first);
  });

  it('no deja la nota en claro en la firma', () => {
    const signature = paymentIntentSignature(mockPaymentIntentKey, mockPaymentIntentKey2, makePaymentIntentSignature());
    expect(signature).not.toContain('1020304050');
    expect(signature.startsWith('est-1|cr-1|4500000|cash|')).toBe(true);
  });

  it('olvida la intención confirmada para que el próximo cobro use otra clave', () => {
    const first = paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey2, INTENT);
    forgetPaymentIntent(mockPaymentIntentKey, mockPaymentIntentKey2, INTENT);
    expect(paymentIntentCount()).toBe(0);
    expect(paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey2, INTENT)).not.toBe(first);
  });

  it('se acota para no crecer sin límite', () => {
    for (let index = 0; index < 60; index += 1) {
      paymentIntentKey(mockPaymentIntentKey, mockPaymentIntentKey2, { ...INTENT, amountMinor: String(index + 1) });
    }
    expect(paymentIntentCount()).toBe(50);
  });
});
