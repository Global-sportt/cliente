import {
  recaudoPayload,
  makeHttp200RecaudoPayload,
  mockEstablishmentId,
  makeConfirmedFetchPaymentsList,
  makeHttp200Response,
  makePaymentsSummaryInput,
  makePaymentsRecaudoInput,
  makePermissionDeniedError,
  makePaymentsRecaudoInput2,
  makeNetworkError,
  makeTimeoutError,
  makeHttp200Response2,
  makeUnauthenticatedError,
  makeHttp200Response3,
  makeHttp200Response4,
  mockNextCursor,
  mockBookingId,
  makeRecaudoViewInput,
  makeList,
  makeSummary,
  mockBookingId2,
  mockStartsAt,
  mockBookingId3,
  mockStartsAt2,
} from './mocks/payments.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/client';
import {
  buildRecaudoView,
  fetchAllRecaudoMovements,
  fetchPaymentsList,
  fetchPaymentsRecaudo,
  fetchPaymentsSummary,
  paymentKeys,
  sortMovementsNewestFirst,
} from '../../src/api/payments';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

describe('payments API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => (makeHttp200RecaudoPayload()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('fetchPaymentsList delega a recaudo', async () => {
    const page = await fetchPaymentsList(mockEstablishmentId, makeConfirmedFetchPaymentsList());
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
    transport.setHandler(() => (makeHttp200Response()));
    const summary = await fetchPaymentsSummary(mockEstablishmentId, makePaymentsSummaryInput());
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
    const result = await fetchPaymentsRecaudo(mockEstablishmentId, makePaymentsRecaudoInput());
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
    transport.setHandler(() => (makePermissionDeniedError()));
    await expect(
      fetchPaymentsRecaudo(mockEstablishmentId, makePaymentsRecaudoInput2()),
    ).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Sin permiso',
    });
  });

  it('normaliza red y timeout en recaudo', async () => {
    transport.setHandler(() => (makeNetworkError()));
    await expect(
      fetchPaymentsRecaudo(mockEstablishmentId, makePaymentsRecaudoInput2()),
    ).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });

    transport.setHandler(() => (makeTimeoutError()));
    await expect(
      fetchPaymentsRecaudo(mockEstablishmentId, makePaymentsRecaudoInput2()),
    ).rejects.toMatchObject({ status: 0, code: 'TIMEOUT' });
  });

  it('un 401 en recaudo intenta refrescar una sola vez', async () => {
    transport.setHandler((config) => {
      if (config.url === '/auth/csrf') return makeHttp200Response2();
      return makeUnauthenticatedError();
    });

    await expect(
      fetchPaymentsRecaudo(mockEstablishmentId, makePaymentsRecaudoInput2()),
    ).rejects.toBeInstanceOf(ApiError);
    expect(transport.requests.map((request) => request.url)).toEqual([
      '/establishments/est-1/payments/recaudo',
      '/auth/csrf',
      '/auth/refresh',
    ]);
  });

  it('fetchAllRecaudoMovements falla si hasMore no trae cursor', async () => {
    transport.setHandler(() => (makeHttp200Response3()));

    await expect(
      fetchAllRecaudoMovements(mockEstablishmentId, makePaymentsRecaudoInput2()),
    ).rejects.toThrow(/cursor/);
  });

  it('fetchAllRecaudoMovements recorre cursores', async () => {
    transport.setHandler(() => (makeHttp200Response4()));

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
            nextCursor: mockNextCursor,
          },
        };
      }
      return {
        status: 200,
        data: {
          ...recaudoPayload,
          movements: [{ ...recaudoPayload.movements[0], bookingId: mockBookingId }],
          hasMore: false,
          nextCursor: null,
        },
      };
    });

    const rows = await fetchAllRecaudoMovements(mockEstablishmentId, makePaymentsSummaryInput());
    expect(rows).toHaveLength(2);
    expect(transport.requests).toHaveLength(2);
  });

  it('arma la vista de recaudo a partir de la respuesta', () => {
    const view = buildRecaudoView(recaudoPayload, makeRecaudoViewInput());

    expect(view.collectedMinor).toBe(75_000n);
    expect(view.collectedCount).toBe(3);
    expect(view.movements).toHaveLength(1);
    expect(view.periodFrom).toBe('2026-11-01');
  });

  it('arma las claves de consulta y ordena del movimiento más reciente al más antiguo', () => {
    expect(paymentKeys.list(mockEstablishmentId, makeList())).toEqual([
      'payments',
      'list',
      'est-1',
      { limit: 2 },
    ]);
    expect(paymentKeys.summary(mockEstablishmentId, makeSummary())).toEqual([
      'payments',
      'summary',
      'est-1',
      { from: '2026-11-01' },
    ]);

    const older = { ...recaudoPayload.movements[0]!, bookingId: mockBookingId2, startsAt: mockStartsAt };
    const newer = { ...recaudoPayload.movements[0]!, bookingId: mockBookingId3, startsAt: mockStartsAt2 };
    const movements = [older, newer];
    expect(sortMovementsNewestFirst(movements).map((row) => row.bookingId)).toEqual([
      'newer',
      'older',
    ]);
    expect(movements.map((row) => row.bookingId)).toEqual(['older', 'newer']);
  });
});