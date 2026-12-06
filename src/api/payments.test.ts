import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

import {
  buildRecaudoView,
  fetchPaymentsList,
  fetchPaymentsRecaudo,
  fetchPaymentsSummary,
  sumCollectedMinor,
} from './payments';

describe('payments API', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('lista el ledger con filtros opcionales', async () => {
    request.mockResolvedValue([]);
    await fetchPaymentsList('est-1', {
      from: '2026-11-01',
      to: '2026-11-28',
      status: 'confirmed',
      paymentMethod: 'transfer',
      spaceId: 'space-1',
    });
    expect(request).toHaveBeenCalledWith('/establishments/est-1/payments', {
      params: {
        from: '2026-11-01',
        to: '2026-11-28',
        status: 'confirmed',
        paymentMethod: 'transfer',
        spaceId: 'space-1',
      },
    });
  });

  it('pide el resumen por rango', async () => {
    request.mockResolvedValue({ totalBookings: 0 });
    await fetchPaymentsSummary('est-1', { from: '2026-11-01', to: '2026-11-28' });
    expect(request).toHaveBeenCalledWith('/establishments/est-1/payments/summary', {
      params: { from: '2026-11-01', to: '2026-11-28' },
    });
  });

  it('pide recaudo unificado', async () => {
    request.mockResolvedValue({ movements: [] });
    await fetchPaymentsRecaudo('est-1', {
      from: '2026-11-01',
      to: '2026-11-28',
      paymentMethod: 'cash',
    });
    expect(request).toHaveBeenCalledWith('/establishments/est-1/payments/recaudo', {
      params: {
        from: '2026-11-01',
        to: '2026-11-28',
        status: undefined,
        paymentMethod: 'cash',
        spaceId: undefined,
      },
    });
  });

  it('arma la vista de recaudo a partir de la respuesta', () => {
    const view = buildRecaudoView(
      {
        from: '2026-11-01',
        to: '2026-11-28',
        timezone: 'America/Bogota',
        currency: 'COP',
        totalsByPaymentMethod: {
          cash: { count: 2, totalMinor: '50000' },
          transfer: { count: 1, totalMinor: '25000' },
          card: { count: 0, totalMinor: '0' },
        },
        movements: [
          {
            bookingId: 'b1',
            publicCode: 'BK1',
            espacio: { id: 's1', name: 'Cancha' },
            jugador: { id: 'u1', displayName: 'Ana' },
            startsAt: '2026-11-10T15:00:00.000Z',
            endsAt: '2026-11-10T16:00:00.000Z',
            status: 'confirmed',
            paymentMethod: 'cash',
            totalMinor: '25000',
            currency: 'COP',
            cancelledAt: null,
          },
        ],
      },
      { from: '2026-11-01', to: '2026-11-28', timezone: 'UTC', currency: 'COP' },
    );

    expect(sumCollectedMinor(view.totalsByPaymentMethod)).toBe(75_000n);
    expect(view.collectedCount).toBe(3);
    expect(view.movements).toHaveLength(1);
    expect(view.periodFrom).toBe('2026-11-01');
  });
});