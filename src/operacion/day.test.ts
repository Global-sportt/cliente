import { describe, expect, it } from 'vitest';
import type { Agenda } from '../api/venue';
import {
  buildShifts,
  cancelledShifts,
  clockMinutes,
  filterShiftsByInterval,
  parseClock,
  summarizeShifts,
} from './day';

const TZ = 'America/Bogota';

function agenda(): Agenda {
  return {
    date: '2026-12-05',
    timezone: TZ,
    currency: 'COP',
    spaces: [
      {
        id: 'space-2',
        name: 'Cancha 2',
        slug: 'cancha-2',
        bookings: [
          {
            id: 'b-2',
            publicCode: 'R-2',
            startsAt: '2026-12-05T18:00:00.000Z',
            endsAt: '2026-12-05T19:00:00.000Z',
            status: 'confirmed',
            totalMinor: '5000000',
            currency: 'COP',
            player: { id: 'p-1', displayName: null, email: 'jugador@test.co' },
            space: { id: 'space-2', name: 'Cancha 2', slug: 'cancha-2' },
          },
        ],
      },
      {
        id: 'space-1',
        name: 'Cancha 1',
        slug: 'cancha-1',
        bookings: [
          {
            id: 'b-1',
            publicCode: 'R-1',
            startsAt: '2026-12-05T15:00:00.000Z',
            endsAt: '2026-12-05T16:00:00.000Z',
            status: 'cancelled',
            totalMinor: '9000000',
            currency: 'COP',
            player: { id: 'p-2', displayName: 'Leo', email: 'leo@test.co' },
            space: { id: 'space-1', name: 'Cancha 1', slug: 'cancha-1' },
          },
        ],
      },
    ],
    totals: {
      bookings: 2,
      revenueMinor: '5000000',
      byStatus: {
        pending_payment: 0,
        confirmed: 1,
        checked_in: 0,
        completed: 0,
        cancelled: 1,
        expired: 0,
        no_show: 0,
      },
    },
  };
}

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
    shifts[0] = { ...shifts[0], totalMinor: 'no-es-numero' };

    expect(summarizeShifts(shifts).revenueMinor).toBe(5000000n);
  });
});

describe('intervalo horario', () => {
  const shifts = buildShifts(agenda());

  it('interpreta horas de la sede', () => {
    expect(clockMinutes('2026-12-05T15:00:00.000Z', TZ)).toBe(600);
    expect(parseClock('10:00')).toBe(600);
    expect(parseClock('24:00')).toBeNull();
    expect(parseClock('9:00')).toBeNull();
  });

  it('filtra por solape con el intervalo', () => {
    expect(
      filterShiftsByInterval(shifts, { from: '10:00', to: '11:00' }, TZ).map(
        (shift) => shift.publicCode,
      ),
    ).toEqual(['R-1']);
    expect(
      filterShiftsByInterval(shifts, { from: '12:00' }, TZ).map(
        (shift) => shift.publicCode,
      ),
    ).toEqual(['R-2']);
    expect(filterShiftsByInterval(shifts, {}, TZ)).toHaveLength(2);
  });

  it('devuelve vacío si el intervalo está invertido', () => {
    expect(
      filterShiftsByInterval(shifts, { from: '13:00', to: '10:00' }, TZ),
    ).toEqual([]);
  });

  it('lista solo las canceladas', () => {
    expect(cancelledShifts(shifts).map((shift) => shift.publicCode)).toEqual([
      'R-1',
    ]);
  });
});
