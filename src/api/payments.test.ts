import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import {
  buildRecaudoView,
  fetchAllRecaudoMovements,
  fetchPaymentsList,
  fetchPaymentsRecaudo,
  fetchPaymentsSummary,
  paymentKeys,
  sortMovementsNewestFirst,
} from './payments';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

const recaudoPayload = {
  from: '2026-11-01',
  to: '2026-11-28',
  timezone: 'America/Bogota',
  currency: 'COP',
  totalsByPaymentMethod: {
    cash: { count: 2, totalMinor: '50000' },
    transfer: { count: 1, totalMinor: '25000' },
    card: { count: 0, totalMinor: '0' },
  },
  cancelledInRange: { count: 0, totalMinor: '0' },
  nextCursor: null,
  hasMore: false,
  movements: [
    {
      bookingId: 'b1',
      publicCode: 'BK1',
      espacio: { id: 's1', name: 'Cancha' },
      jugador: { id: 'u1', displayName: 'Ana' },
      startsAt: '2026-11-10T15:00:00.000Z',
      endsAt: '2026-11-10T16:00:00.000Z',
      status: 'confirmed' as const,
      paymentMethod: 'cash' as const,
      totalMinor: '25000',
      discountMinor: '0',
      currency: 'COP',
      cancelledAt: null,
    },
  ],
};

describe('payments API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => ({
      status: 200,
      data: recaudoPayload,
    }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('fetchPaymentsList delega a recaudo', async () => {
    const page = await fetchPaymentsList('est-1', {
      from: '2026-11-01',
      to: '2026-11-28',
      status: 'confirmed',
      paymentMethod: 'transfer',
      spaceId: 'space-1',
    });
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/payments/recaudo');
    expect(request.params).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-28',
      status: 'confirmed',
      paymentMethod: 'transfer',
      spaceId: 'space-1',
    });
    expect(page.items).toHaveLength(1);
    expect(page.hasMore).toBe(false);
  });

  it('fetchPaymentsSummary pide recaudo con includeSummary', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        ...recaudoPayload,
        summary: { totalBookings: 3, from: '2026-11-01', to: '2026-11-28' },
      },
    }));
    const summary = await fetchPaymentsSummary('est-1', {
      from: '2026-11-01',
      to: '2026-11-28',
    });
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/payments/recaudo');
    expect(request.params).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-28',
      includeSummary: 'true',
      limit: '1',
    });
    expect(summary.totalBookings).toBe(3);
  });

  it('GET recaudo pasa por el cliente real y devuelve la respuesta', async () => {
    const result = await fetchPaymentsRecaudo('est-1', {
      from: '2026-11-01',
      to: '2026-11-28',
      paymentMethod: 'cash',
    });
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/payments/recaudo');
    expect(request.method).toBe('get');
    expect(request.params).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-28',
      paymentMethod: 'cash',
    });
    expect(result.movements).toHaveLength(1);
    expect(result.totalsByPaymentMethod.cash.totalMinor).toBe('50000');
  });

  it('normaliza un 403 al pedir recaudo', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: { status: 403, code: 'PERMISSION_DENIED', message: 'Sin permiso' },
    }));
    await expect(
      fetchPaymentsRecaudo('est-1', { from: '2026-11-01', to: '2026-11-28' }),
    ).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Sin permiso',
    });
  });

  it('normaliza red y timeout en recaudo', async () => {
    transport.setHandler(() => ({ error: 'network' }));
    await expect(
      fetchPaymentsRecaudo('est-1', { from: '2026-11-01', to: '2026-11-28' }),
    ).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });

    transport.setHandler(() => ({ error: 'timeout' }));
    await expect(
      fetchPaymentsRecaudo('est-1', { from: '2026-11-01', to: '2026-11-28' }),
    ).rejects.toMatchObject({ status: 0, code: 'TIMEOUT' });
  });

  it('un 401 en recaudo intenta refrescar una sola vez', async () => {
    transport.setHandler((config) => {
      if (config.url === '/auth/csrf') return { status: 200, data: {} };
      return {
        status: 401,
        data: { status: 401, code: 'UNAUTHENTICATED', message: 'no' },
      };
    });

    await expect(
      fetchPaymentsRecaudo('est-1', { from: '2026-11-01', to: '2026-11-28' }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(transport.requests.map((request) => request.url)).toEqual([
      '/establishments/est-1/payments/recaudo',
      '/auth/csrf',
      '/auth/refresh',
    ]);
  });

  it('fetchAllRecaudoMovements falla si hasMore no trae cursor', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        ...recaudoPayload,
        hasMore: true,
        nextCursor: null,
        movements: recaudoPayload.movements,
      },
    }));

    await expect(
      fetchAllRecaudoMovements('est-1', { from: '2026-11-01', to: '2026-11-28' }),
    ).rejects.toThrow(/cursor/);
  });

  it('fetchAllRecaudoMovements recorre cursores', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        ...recaudoPayload,
        movements: recaudoPayload.movements,
        hasMore: false,
        nextCursor: null,
      },
    }));

    let calls = 0;
    transport.setHandler(() => {
      calls += 1;
      if (calls === 1) {
        return {
          status: 200,
          data: {
            ...recaudoPayload,
            movements: [recaudoPayload.movements[0]],
            hasMore: true,
            nextCursor: 'page-2',
          },
        };
      }
      return {
        status: 200,
        data: {
          ...recaudoPayload,
          movements: [{ ...recaudoPayload.movements[0], bookingId: 'b2' }],
          hasMore: false,
          nextCursor: null,
        },
      };
    });

    const rows = await fetchAllRecaudoMovements('est-1', {
      from: '2026-11-01',
      to: '2026-11-28',
    });
    expect(rows).toHaveLength(2);
    expect(transport.requests).toHaveLength(2);
  });

  it('arma la vista de recaudo a partir de la respuesta', () => {
    const view = buildRecaudoView(recaudoPayload, {
      from: '2026-11-01',
      to: '2026-11-28',
      timezone: 'UTC',
      currency: 'COP',
    });

    expect(view.collectedMinor).toBe(75_000n);
    expect(view.collectedCount).toBe(3);
    expect(view.movements).toHaveLength(1);
    expect(view.periodFrom).toBe('2026-11-01');
  });

  it('arma las claves de consulta y ordena del movimiento más reciente al más antiguo', () => {
    expect(paymentKeys.list('est-1', { limit: 2 })).toEqual([
      'payments',
      'list',
      'est-1',
      { limit: 2 },
    ]);
    expect(paymentKeys.summary('est-1', { from: '2026-11-01' })).toEqual([
      'payments',
      'summary',
      'est-1',
      { from: '2026-11-01' },
    ]);

    const older = { ...recaudoPayload.movements[0]!, bookingId: 'older', startsAt: '2026-11-10T15:00:00.000Z' };
    const newer = { ...recaudoPayload.movements[0]!, bookingId: 'newer', startsAt: '2026-11-12T15:00:00.000Z' };
    const movements = [older, newer];
    expect(sortMovementsNewestFirst(movements).map((row) => row.bookingId)).toEqual([
      'newer',
      'older',
    ]);
    expect(movements.map((row) => row.bookingId)).toEqual(['older', 'newer']);
  });
});