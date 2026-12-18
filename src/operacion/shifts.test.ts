import { describe, expect, it } from 'vitest';
import type { Shift, ShiftClose } from '../api/shifts';
import type { EstablishmentMembership } from '../api/venue';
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
} from './shifts';

const TZ = 'America/Bogota';

function close(overrides: Partial<ShiftClose> = {}): ShiftClose {
  return {
    id: 'close-1',
    closedAt: '2026-12-05T23:00:00.000Z',
    closedByUserId: 'user-dora',
    responsibleUserId: 'user-ana',
    reopenedAt: null,
    reopenedByUserId: null,
    bookingsCount: 3,
    noShowCount: 1,
    cancelledCount: 2,
    totalMinor: '7500000',
    adjustmentsTotalMinor: '-500000',
    currency: 'COP',
    paymentTotals: [
      { paymentMethod: 'cash', bookingsCount: 2, totalMinor: '5000000' },
      { paymentMethod: 'transfer', bookingsCount: 1, totalMinor: '2500000' },
    ],
    adjustments: [
      { paymentMethod: 'cash', amountMinor: '-500000', reason: 'Devolución' },
    ],
    ...overrides,
  };
}

function shift(overrides: Partial<Shift> = {}): Shift {
  return {
    id: 'shift-1',
    establishmentId: 'est-1',
    date: '2026-12-05',
    startsAt: '2026-12-05T15:00:00.000Z',
    endsAt: '2026-12-05T19:00:00.000Z',
    status: 'open',
    responsibleUserId: 'user-ana',
    openedAt: '2026-12-04T12:00:00.000Z',
    openedByUserId: 'user-dora',
    closedAt: null,
    closedByUserId: null,
    closes: [],
    ...overrides,
  };
}

function member(userId: string, name: string | null): EstablishmentMembership {
  return {
    id: `membership-${userId}`,
    userId,
    establishmentId: 'est-1',
    status: 'active',
    user: { email: `${userId}@sede.test`, displayName: name },
    groups: [{ slug: 'staff', name: 'staff' }],
  };
}

describe('estado del turno', () => {
  it('distingue abierto, cerrado y reabierto', () => {
    expect(shiftPhase(shift())).toBe('open');
    expect(shiftPhase(shift({ status: 'closed', closes: [close()] }))).toBe(
      'closed',
    );
    expect(
      shiftPhase(
        shift({
          status: 'open',
          closes: [close({ reopenedAt: '2026-12-06T10:00:00.000Z' })],
        }),
      ),
    ).toBe('reopened');
  });

  it('toma la foto más reciente por closedAt', () => {
    const older = close({ id: 'viejo', closedAt: '2026-12-05T20:00:00.000Z' });
    const newer = close({ id: 'nuevo', closedAt: '2026-12-05T23:00:00.000Z' });

    expect(latestClose(shift({ closes: [older, newer] }))?.id).toBe('nuevo');
    expect(latestClose(shift())).toBeNull();
  });

  it('ordena y filtra por fecha local', () => {
    const shifts = [
      shift({ id: 'b', startsAt: '2026-12-05T18:00:00.000Z' }),
      shift({ id: 'a', startsAt: '2026-12-05T15:00:00.000Z' }),
      shift({
        id: 'otro-dia',
        date: '2026-12-04',
        startsAt: '2026-12-04T15:00:00.000Z',
      }),
    ];

    expect(sortShifts(shifts).map((item) => item.id)).toEqual([
      'otro-dia',
      'a',
      'b',
    ]);
    expect(shiftsForDate(shifts, '2026-12-05').map((item) => item.id)).toEqual([
      'a',
      'b',
    ]);
  });
});

describe('responsable', () => {
  const memberships = [member('user-ana', 'Ana Dueña'), member('user-leo', null)];

  it('resuelve nombre, correo y un fallback sin inventar', () => {
    expect(responsibleName('user-ana', memberships)).toBe('Ana Dueña');
    expect(responsibleName('user-leo', memberships)).toBe('user-leo@sede.test');
    expect(responsibleName('user-fuera', memberships)).toBe('Usuario user-fue');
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
        close({
          openingCashMinor: '0',
          cashSalesMinor: '5000000',
          withdrawalsTotalMinor: '1000000',
          shiftTotalMinor: '7500000',
          profitMinor: '7500000',
          expectedCashMinor: '3500000',
          countedCashMinor: '3000000',
          cashDifferenceMinor: '-500000',
        }),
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
    expect(liveCashDisplay(shift({ expectedCashMinor: '200000', profitMinor: '0' }))).toMatchObject({
      expectedCashMinor: '200000',
      countedCashMinor: null,
    });
    expect(withdrawalTaker({ withdrawnByName: 'Caja', withdrawnByUserId: null })).toBe('Caja');
  });

  it('aplana el histórico de todas las fotos, la más reciente primero', () => {
    const shifts = [
      shift({
        id: 'a',
        closes: [close({ id: 'a-1', closedAt: '2026-12-05T20:00:00.000Z' })],
      }),
      shift({
        id: 'b',
        closes: [close({ id: 'b-1', closedAt: '2026-12-05T23:00:00.000Z' })],
      }),
    ];

    expect(closeHistory(shifts).map((row) => row.close.id)).toEqual([
      'b-1',
      'a-1',
    ]);
  });
});

describe('intervalo de turnos', () => {
  const shifts = [
    shift({
      id: 'manana',
      startsAt: '2026-12-05T13:00:00.000Z',
      endsAt: '2026-12-05T17:00:00.000Z',
    }),
    shift({
      id: 'tarde',
      startsAt: '2026-12-05T18:00:00.000Z',
      endsAt: '2026-12-05T22:00:00.000Z',
    }),
  ];

  it('filtra por solape en hora de la sede', () => {
    expect(
      filterShiftsByInterval(shifts, { from: '09:00', to: '11:00' }, TZ).map(
        (item) => item.id,
      ),
    ).toEqual(['manana']);
    expect(
      filterShiftsByInterval(shifts, { from: '14:00', to: '15:00' }, TZ).map(
        (item) => item.id,
      ),
    ).toEqual(['tarde']);
    expect(filterShiftsByInterval(shifts, {}, TZ)).toHaveLength(2);
  });
});

describe('horas del alta', () => {
  it('acepta HH:MM y 24:00 solo como fin', () => {
    expect(parseShiftTime('08:00')).toBe(480);
    expect(parseShiftTime('24:00')).toBeNull();
    expect(parseShiftTime('24:00', { allowEndOfDay: true })).toBe(1440);
    expect(parseShiftTime('7:00')).toBeNull();
  });

  it('valida el rango completo', () => {
    expect(shiftTimeError('08:00', '12:00')).toBeNull();
    expect(shiftTimeError('08:00', '24:00')).toBeNull();
    expect(shiftTimeError('12:00', '08:00')).toContain('posterior');
    expect(shiftTimeError('08:00', '08:00')).toContain('posterior');
    expect(shiftTimeError('', '08:00')).toContain('inicio');
    expect(shiftTimeError('08:00', '')).toContain('fin');
  });
});

describe('caja inicial', () => {
  it('convierte pesos enteros a unidades menores', () => {
    expect(pesosToMinor('')).toBe(0);
    expect(pesosToMinor('50.000')).toBe(5_000_000);
    expect(pesosToMinor('0')).toBe(0);
  });

  it('rechaza centavos, signos y texto', () => {
    expect(pesosToMinor('10,5')).toBeNull();
    expect(pesosToMinor('-1')).toBeNull();
    expect(pesosToMinor('diez')).toBeNull();
  });
});
