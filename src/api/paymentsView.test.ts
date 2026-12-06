import { describe, expect, it } from 'vitest';
import { buildRecaudoView, emptyPaymentMethodTotals } from './payments';

describe('buildRecaudoView', () => {
  it('usa ceros cuando aún no hay respuesta de la API', () => {
    const view = buildRecaudoView(undefined, {
      from: '2026-12-01',
      to: '2026-12-06',
      timezone: 'America/Bogota',
      currency: 'COP',
    });

    expect(view.totalsByPaymentMethod).toEqual(emptyPaymentMethodTotals());
    expect(view.movements).toEqual([]);
    expect(view.periodFrom).toBe('2026-12-01');
  });
});