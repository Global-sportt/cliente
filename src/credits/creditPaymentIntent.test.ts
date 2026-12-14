import { beforeEach, describe, expect, it } from 'vitest';
import {
  forgetPaymentIntent,
  paymentIntentCount,
  paymentIntentKey,
  paymentIntentSignature,
  resetPaymentIntents,
} from './creditPaymentIntent';

const INTENT = { amountMinor: '4500000', method: 'cash', note: null };

describe('intenciones de abono', () => {
  beforeEach(resetPaymentIntents);

  it('reutiliza la clave de la misma intención bajo la misma cuenta y sede', () => {
    const first = paymentIntentKey('est-1', 'cr-1', INTENT);
    // El panel se desmontó y se volvió a abrir: no queda estado de componente.
    expect(paymentIntentKey('est-1', 'cr-1', INTENT)).toBe(first);
    expect(paymentIntentCount()).toBe(1);
  });

  it('abre una intención nueva al cambiar monto, método o nota', () => {
    const first = paymentIntentKey('est-1', 'cr-1', INTENT);
    expect(paymentIntentKey('est-1', 'cr-1', { ...INTENT, amountMinor: '100' })).not.toBe(first);
    expect(paymentIntentKey('est-1', 'cr-1', { ...INTENT, method: 'transfer' })).not.toBe(first);
    expect(paymentIntentKey('est-1', 'cr-1', { ...INTENT, note: 'otra' })).not.toBe(first);
  });

  it('separa cuentas y sedes distintas', () => {
    const first = paymentIntentKey('est-1', 'cr-1', INTENT);
    expect(paymentIntentKey('est-1', 'cr-2', INTENT)).not.toBe(first);
    expect(paymentIntentKey('est-2', 'cr-1', INTENT)).not.toBe(first);
  });

  it('no deja la nota en claro en la firma', () => {
    const signature = paymentIntentSignature('est-1', 'cr-1', {
      ...INTENT,
      note: 'cédula 1020304050',
    });
    expect(signature).not.toContain('1020304050');
    expect(signature.startsWith('est-1|cr-1|4500000|cash|')).toBe(true);
  });

  it('olvida la intención confirmada para que el próximo cobro use otra clave', () => {
    const first = paymentIntentKey('est-1', 'cr-1', INTENT);
    forgetPaymentIntent('est-1', 'cr-1', INTENT);
    expect(paymentIntentCount()).toBe(0);
    expect(paymentIntentKey('est-1', 'cr-1', INTENT)).not.toBe(first);
  });

  it('se acota para no crecer sin límite', () => {
    for (let index = 0; index < 60; index += 1) {
      paymentIntentKey('est-1', 'cr-1', { ...INTENT, amountMinor: String(index + 1) });
    }
    expect(paymentIntentCount()).toBe(50);
  });
});
