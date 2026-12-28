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
  makeClosedStatus,
  makeCloseShift,
  makeCloseShift2,
  makeHttp200Response2,
  mockFetchShiftWithdrawals,
  mockFetchShiftWithdrawals2,
  makeHttp201Id,
  makeShiftWithdrawalInput,
  makeHttp200Shift,
  makeRunLateSessionSwitch,
  makeRunLateSessionSwitch2,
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

  it('cierra un turno con el efectivo contado', async () => {
    transport.setHandler(() => (makeClosedStatus()));

    await closeShift(sampleData.e1Id, sampleData.s1, makeCloseShift());

    expect(transport.requests[0].url).toBe('/establishments/e1/shifts/s%201/close');
    expect(transport.requests[0].method).toBe('post');
    expect(bodyOf(transport.requests[0].data)).toEqual({ countedCashMinor: 0 });
  });

  it('envía los ajustes del cierre', async () => {
    transport.setHandler(() => (makeClosedStatus()));

    await closeShift(sampleData.e1Id, sampleData.s1Id, makeCloseShift2());

    expect(bodyOf(transport.requests[0].data)).toMatchObject({
      countedCashMinor: 4_500_000,
      adjustments: [{ paymentMethod: 'cash', amountMinor: 5000, reason: 'Propina' }],
    });
  });

  it('lista y registra retiros de caja del turno', async () => {
    transport.setHandler(() => (makeHttp200Response2()));

    await fetchShiftWithdrawals(mockFetchShiftWithdrawals, mockFetchShiftWithdrawals2);
    expect(transport.requests[0].url).toBe('/establishments/e1/shifts/s1/withdrawals');
    expect(transport.requests[0].method).toBe('get');

    transport.setHandler(() => (makeHttp201Id()));
    await createShiftWithdrawal(mockFetchShiftWithdrawals, mockFetchShiftWithdrawals2, makeShiftWithdrawalInput());
    expect(transport.requests[1].method).toBe('post');
    expect(bodyOf(transport.requests[1].data)).toMatchObject({
      amountMinor: 1_000_000,
      withdrawnByName: 'Caja',
    });
  });

  it('reapertura y reasignación usan sus rutas dedicadas', async () => {
    transport.setHandler(() => (makeHttp200Shift()));

    await reopenShift(sampleData.e1Id, sampleData.s1Id);
    await reassignShiftResponsible(sampleData.e1Id, sampleData.s1Id, sampleData.u2Id);

    expect(transport.requests[0].url).toBe('/establishments/e1/shifts/s1/reopen');
    expect(transport.requests[0].method).toBe('post');
    expect(transport.requests[1].url).toBe('/establishments/e1/shifts/s1/responsible');
    expect(transport.requests[1].method).toBe('patch');
    expect(bodyOf(transport.requests[1].data)).toEqual({ responsibleUserId: 'u2' });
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
      () => closeShift(sampleData.e1Id, sampleData.s1Id, makeCloseShift()),
      makeRunLateSessionSwitch2(),
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/e1/shifts/s1/close'),
    ).toHaveLength(1);
  });
});
