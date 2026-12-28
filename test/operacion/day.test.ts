import {
  sampleData,
  TZ,
  agenda,
  mockClockMinutes,
  makeFilterShiftsByInterval,
  makeFilterShiftsByInterval2,
  makeFilterShiftsByInterval3,
} from './mocks/day.mock';
import { describe, expect, it } from 'vitest';

import {
  buildShifts,
  cancelledShifts,
  clockMinutes,
  filterShiftsByInterval,
  parseClock,
  summarizeShifts,
} from '../../src/operacion/day';

describe('buildShifts', () => {
  it('aplana las canchas y ordena por hora de inicio', () => {
    const shifts = buildShifts(agenda());

    expect(shifts.map((shift) => shift.publicCode)).toEqual(['R-1', 'R-2']);
    expect(shifts[0].spaceName).toBe('Cancha 1');
    expect(shifts[1].playerName).toBe('jugador@test.co');
  });

  it('devuelve lista vacía sin agenda', () => {
    expect(buildShifts(undefined)).toEqual([]);
  });
});

describe('summarizeShifts', () => {
  it('cuenta estados y excluye canceladas de los ingresos', () => {
    const summary = summarizeShifts(buildShifts(agenda()));

    expect(summary.total).toBe(2);
    expect(summary.cancelled).toBe(1);
    expect(summary.byStatus.confirmed).toBe(1);
    expect(summary.revenueMinor).toBe(5000000n);
  });

  it('no rompe con importes corruptos', () => {
    const shifts = buildShifts(agenda());
    shifts[0] = { ...shifts[0], totalMinor: sampleData.totalMinor };

    expect(summarizeShifts(shifts).revenueMinor).toBe(5000000n);
  });
});

describe('intervalo horario', () => {
  const shifts = buildShifts(agenda());

  it('interpreta horas de la sede', () => {
    expect(clockMinutes(mockClockMinutes, TZ)).toBe(600);
    expect(parseClock(sampleData.time)).toBe(600);
    expect(parseClock(sampleData.time2)).toBeNull();
    expect(parseClock(sampleData.time3)).toBeNull();
  });

  it('filtra por solape con el intervalo', () => {
    expect(
      filterShiftsByInterval(shifts, makeFilterShiftsByInterval(), TZ).map(
        (shift) => shift.publicCode,
      ),
    ).toEqual(['R-1']);
    expect(
      filterShiftsByInterval(shifts, makeFilterShiftsByInterval2(), TZ).map(
        (shift) => shift.publicCode,
      ),
    ).toEqual(['R-2']);
    expect(filterShiftsByInterval(shifts, {}, TZ)).toHaveLength(2);
  });

  it('devuelve vacío si el intervalo está invertido', () => {
    expect(
      filterShiftsByInterval(shifts, makeFilterShiftsByInterval3(), TZ),
    ).toEqual([]);
  });

  it('lista solo las canceladas', () => {
    expect(cancelledShifts(shifts).map((shift) => shift.publicCode)).toEqual([
      'R-1',
    ]);
  });
});
