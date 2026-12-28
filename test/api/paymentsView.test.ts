import { makeRecaudoViewInput } from './mocks/paymentsView.mock';
import { describe, expect, it } from 'vitest';
import { buildRecaudoView, emptyPaymentMethodTotals } from '../../src/api/payments';

describe('buildRecaudoView', () => {
  it('usa ceros cuando aún no hay respuesta de la API', () => {
    const view = buildRecaudoView(undefined, makeRecaudoViewInput());

    expect(view.totalsByPaymentMethod).toEqual(emptyPaymentMethodTotals());
    expect(view.movements).toEqual([]);
    expect(view.periodFrom).toBe('2026-12-01');
  });
});