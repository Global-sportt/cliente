import {
  sampleData,
  TZ,
  close,
  shift,
  makeClosedShift,
  makeOpenShift,
  makeClose,
  makeClose2,
  makeShifts,
  mockShiftsForDate,
  makeMemberships,
  makeClose3,
  makeShift,
  makeWithdrawalTaker,
  makeShifts2,
  makeShifts3,
  makeFilterShiftsByInterval,
  makeFilterShiftsByInterval2,
  makeParseShiftTime,
} from './mocks/shifts.mock';
import { describe, expect, it } from 'vitest';

import {
  closeCashDisplay,
  closeHistory,
  closeTotals,
  filterShiftsByInterval,
  latestClose,
  liveCashDisplay,
  parseShiftTime,
  pesosToMinor,
  responsibleName,
  shiftPaymentRows,
  shiftPhase,
  shiftTimeError,
  shiftsForDate,
  sortShifts,
  withdrawalTaker,
} from '../../src/operacion/shifts';

describe('estado del turno', () => {
  it('distingue abierto, cerrado y reabierto', () => {
    expect(shiftPhase(shift())).toBe('open');
    expect(shiftPhase(shift(makeClosedShift()))).toBe(
      'closed',
    );
    expect(
      shiftPhase(
        shift(makeOpenShift()),
      ),
    ).toBe('reopened');
  });

  it('toma la foto más reciente por closedAt', () => {
    const older = close(makeClose());
    const newer = close(makeClose2());

    expect(latestClose(shift({ closes: [older, newer] }))?.id).toBe('nuevo');
    expect(latestClose(shift())).toBeNull();
  });

  it('ordena y filtra por fecha local', () => {
    const shifts = makeShifts();

    expect(sortShifts(shifts).map((item) => item.id)).toEqual([
      'otro-dia',
      'a',
      'b',
    ]);
    expect(shiftsForDate(shifts, mockShiftsForDate).map((item) => item.id)).toEqual([
      'a',
      'b',
    ]);
  });
});

describe('responsable', () => {
  const memberships = makeMemberships();

  it('resuelve nombre, correo y un fallback sin inventar', () => {
    expect(responsibleName(sampleData.userAna, memberships)).toBe('Ana Dueña');
    expect(responsibleName(sampleData.userLeo, memberships)).toBe('user-leo@sede.test');
    expect(responsibleName(sampleData.userFuera, memberships)).toBe('Usuario user-fue');
  });
});

describe('foto de cierre', () => {
  it('arma las filas de los tres medios de pago con sus ajustes', () => {
    const rows = shiftPaymentRows(close());

    expect(rows).toEqual([
      {
        method: 'cash',
        label: 'Efectivo',
        bookingsCount: 2,
        totalMinor: '5000000',
        adjustmentMinor: '-500000',
      },
      {
        method: 'transfer',
        label: 'Transferencia',
        bookingsCount: 1,
        totalMinor: '2500000',
        adjustmentMinor: '0',
      },
      {
        method: 'card',
        label: 'Tarjeta',
        bookingsCount: 0,
        totalMinor: '0',
        adjustmentMinor: '0',
      },
    ]);
    expect(shiftPaymentRows(null)).toHaveLength(3);
  });

  it('suma reservas y ajustes sin recalcular la API', () => {
    expect(closeTotals(close())).toEqual({
      bookingsMinor: 7500000n,
      adjustmentsMinor: -500000n,
      totalMinor: 7000000n,
    });
  });

  it('lee ganancia, efectivo esperado y diferencia sin recalcular', () => {
    expect(
      closeCashDisplay(
        close(makeClose3()),
      ),
    ).toEqual({
      openingCashMinor: '0',
      cashSalesMinor: '5000000',
      withdrawalsTotalMinor: '1000000',
      shiftTotalMinor: '7500000',
      profitMinor: '7500000',
      expectedCashMinor: '3500000',
      countedCashMinor: '3000000',
      cashDifferenceMinor: '-500000',
    });
    expect(liveCashDisplay(shift(makeShift()))).toMatchObject({
      expectedCashMinor: '200000',
      countedCashMinor: null,
    });
    expect(withdrawalTaker(makeWithdrawalTaker())).toBe('Caja');
  });

  it('aplana el histórico de todas las fotos, la más reciente primero', () => {
    const shifts = makeShifts2();

    expect(closeHistory(shifts).map((row) => row.close.id)).toEqual([
      'b-1',
      'a-1',
    ]);
  });
});

describe('intervalo de turnos', () => {
  const shifts = makeShifts3();

  it('filtra por solape en hora de la sede', () => {
    expect(
      filterShiftsByInterval(shifts, makeFilterShiftsByInterval(), TZ).map(
        (item) => item.id,
      ),
    ).toEqual(['manana']);
    expect(
      filterShiftsByInterval(shifts, makeFilterShiftsByInterval2(), TZ).map(
        (item) => item.id,
      ),
    ).toEqual(['tarde']);
    expect(filterShiftsByInterval(shifts, {}, TZ)).toHaveLength(2);
  });
});

describe('horas del alta', () => {
  it('acepta HH:MM y 24:00 solo como fin', () => {
    expect(parseShiftTime(sampleData.time)).toBe(480);
    expect(parseShiftTime(sampleData.time2)).toBeNull();
    expect(parseShiftTime(sampleData.time2, makeParseShiftTime())).toBe(1440);
    expect(parseShiftTime(sampleData.time3)).toBeNull();
  });

  it('valida el rango completo', () => {
    expect(shiftTimeError(sampleData.time, sampleData.time4)).toBeNull();
    expect(shiftTimeError(sampleData.time, sampleData.time2)).toBeNull();
    expect(shiftTimeError(sampleData.time4, sampleData.time)).toContain('posterior');
    expect(shiftTimeError(sampleData.time, sampleData.time)).toContain('posterior');
    expect(shiftTimeError(sampleData.emptyText, sampleData.time)).toContain('inicio');
    expect(shiftTimeError(sampleData.time, sampleData.emptyText)).toContain('fin');
  });
});

describe('caja inicial', () => {
  it('convierte pesos enteros a unidades menores', () => {
    expect(pesosToMinor(sampleData.emptyText)).toBe(0);
    expect(pesosToMinor(sampleData.amountWithPoint)).toBe(5_000_000);
    expect(pesosToMinor(sampleData.zeroAmount)).toBe(0);
  });

  it('rechaza centavos, signos y texto', () => {
    expect(pesosToMinor(sampleData.amountWithComma)).toBeNull();
    expect(pesosToMinor(sampleData.negativeAmount)).toBeNull();
    expect(pesosToMinor(sampleData.diez)).toBeNull();
  });
});
