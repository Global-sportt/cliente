/** @vitest-environment node */
import {
  sampleData,
  shift,
  makeHttp200Response,
  mockFetchShifts,
  mockFetchShifts2,
  mockFetchShifts3,
  makeHttp201Shift,
  makeOpenShift,
  mockFetchShiftWithdrawals,
  mockFetchShiftWithdrawals2,
  makeRunLateSessionSwitch,
} from './mocks/shifts.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeShift,
  createShiftWithdrawal,
  fetchShiftWithdrawals,
  fetchShifts,
  openShift,
  reassignShiftResponsible,
  reopenShift,
  shiftKeys,
} from '../../src/api/shifts';
import { installTransport, runLateSessionSwitch } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  // El cliente lee la cookie CSRF de `document`; en node no existe.
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport();
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

const bodyOf = (raw: unknown): unknown =>
  typeof raw === 'string' ? JSON.parse(raw) : raw;

describe('turnos', () => {
  it('lista los turnos de la sede con el rango pedido', async () => {
    transport.setHandler(() => (makeHttp200Response()));

    const shifts = await fetchShifts(mockFetchShifts, mockFetchShifts2, mockFetchShifts3);

    expect(shifts).toEqual([shift]);
    expect(transport.requests[0].url).toBe('/establishments/e%201/shifts');
    expect(transport.requests[0].method).toBe('get');
    expect(transport.requests[0].params).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('abre un turno con fecha, horas y responsable', async () => {
    transport.setHandler(() => (makeHttp201Shift()));

    const created = await openShift(sampleData.e1Id, makeOpenShift());

    expect(created).toEqual(shift);
    expect(transport.requests[0].url).toBe('/establishments/e1/shifts');
    expect(transport.requests[0].method).toBe('post');
    expect(bodyOf(transport.requests[0].data)).toMatchObject({ responsibleUserId: 'u1' });
  });

  it('cierra un turno con la versión y los totales observados al contar', async () => {
    transport.setHandler(() => ({ status: 200, data: { ...shift, status: 'closed' } }));

    await closeShift('e1', 's 1', {
      countedCashMinor: 0,
      openingVersion: 3,
      withdrawalsTotalMinor: '1000000',
      cashSalesMinor: '5000000',
    });

    expect(transport.requests[0].url).toBe('/establishments/e1/shifts/s%201/close');
    expect(transport.requests[0].method).toBe('post');
    expect(bodyOf(transport.requests[0].data)).toEqual({
      countedCashMinor: 0,
      openingVersion: 3,
      withdrawalsTotalMinor: '1000000',
      cashSalesMinor: '5000000',
    });
  });

  it('envía los ajustes y la declaración pendiente al cerrar', async () => {
    transport.setHandler(() => ({ status: 200, data: { ...shift, status: 'closed' } }));

    await closeShift('e1', 's1', {
      countedCashMinor: 4_500_000,
      openingVersion: 1,
      withdrawalsTotalMinor: '0',
      cashSalesMinor: '7500000',
      cashCountId: 'count-1',
      adjustments: [{ paymentMethod: 'cash', amountMinor: 5000, reason: 'Propina' }],
    });

    expect(bodyOf(transport.requests[0].data)).toMatchObject({
      countedCashMinor: 4_500_000,
      openingVersion: 1,
      withdrawalsTotalMinor: '0',
      cashSalesMinor: '7500000',
      cashCountId: 'count-1',
      adjustments: [{ paymentMethod: 'cash', amountMinor: 5000, reason: 'Propina' }],
    });
  });

  it('conserva una cadena decimal exacta para conteos fuera del rango seguro', async () => {
    transport.setHandler(() => ({ status: 200, data: { ...shift, status: 'closed' } }));

    await closeShift('e1', 's1', {
      countedCashMinor: '9223372036854775807',
      openingVersion: 1,
      withdrawalsTotalMinor: '0',
      cashSalesMinor: '0',
    });

    expect(bodyOf(transport.requests[0].data)).toMatchObject({
      countedCashMinor: '9223372036854775807',
    });
  });

  it('lista y registra retiros con clave de idempotencia y versión', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await fetchShiftWithdrawals(mockFetchShiftWithdrawals, mockFetchShiftWithdrawals2);
    expect(transport.requests[0].url).toBe('/establishments/e1/shifts/s1/withdrawals');
    expect(transport.requests[0].method).toBe('get');

    transport.setHandler(() => ({
      status: 201,
      data: {
        id: 'w1',
        openingVersion: 2,
        amountMinor: '1000000',
        withdrawnAt: '2026-12-13T16:00:00.000Z',
        recordedByUserId: 'u1',
        withdrawnByUserId: null,
        withdrawnByName: 'Caja',
      },
    }));
    await createShiftWithdrawal(
      'e1',
      's1',
      {
        openingVersion: 2,
        amountMinor: 1_000_000,
        withdrawnByName: 'Caja',
      },
      'retiro-key-1',
    );
    expect(transport.requests[1].method).toBe('post');
    expect(transport.requests[1].headers?.['Idempotency-Key']).toBe('retiro-key-1');
    expect(bodyOf(transport.requests[1].data)).toMatchObject({
      openingVersion: 2,
      amountMinor: 1_000_000,
      withdrawnByName: 'Caja',
    });
  });

  it('reapertura envía el cierre elegido y la reasignación la versión', async () => {
    transport.setHandler(() => ({ status: 200, data: shift }));

    await reopenShift('e1', 's1', { closeId: 'close-1' });
    await reopenShift('e1', 's1', { closeId: 'close-1', verifiedOpeningCashMinor: 0 });
    await reassignShiftResponsible('e1', 's1', {
      openingVersion: 4,
      responsibleUserId: 'u2',
    });

    expect(transport.requests[0].url).toBe('/establishments/e1/shifts/s1/reopen');
    expect(transport.requests[0].method).toBe('post');
    expect(bodyOf(transport.requests[0].data)).toEqual({ closeId: 'close-1' });
    expect(bodyOf(transport.requests[1].data)).toEqual({
      closeId: 'close-1',
      verifiedOpeningCashMinor: 0,
    });
    expect(transport.requests[2].url).toBe('/establishments/e1/shifts/s1/responsible');
    expect(transport.requests[2].method).toBe('patch');
    expect(bodyOf(transport.requests[2].data)).toEqual({
      openingVersion: 4,
      responsibleUserId: 'u2',
    });
  });

  it('expone la clave de caché por sede y rango', () => {
    expect(shiftKeys.list('e1', 'a', 'b')).toEqual(['shifts', 'e1', 'a', 'b']);
  });

  it('no entrega la lectura de turnos de otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () => fetchShifts(mockFetchShiftWithdrawals, mockFetchShifts2, mockFetchShifts3),
      makeRunLateSessionSwitch(),
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(urls.filter((url) => url === '/establishments/e1/shifts')).toHaveLength(1);
  });

  it('no reenvía el cierre del turno bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () =>
        closeShift('e1', 's1', {
          countedCashMinor: 0,
          openingVersion: 1,
          withdrawalsTotalMinor: '0',
          cashSalesMinor: '0',
        }),
      { url: '/establishments/e1/shifts/s1/close', method: 'post' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/e1/shifts/s1/close'),
    ).toHaveLength(1);
  });
});
