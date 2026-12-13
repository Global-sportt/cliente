import { describe, expect, it } from 'vitest';
import type { MonthlyReportBooking, MonthlyReportResponse } from '../api/monthlyReport';
import {
  customerLabel,
  filterReportBookings,
  loyalCustomers,
  minorValue,
  recaudoSummaryFromReport,
  reportMovementRows,
} from './recaudoReport';

function booking(overrides: Partial<MonthlyReportBooking> = {}): MonthlyReportBooking {
  return {
    id: 'b1',
    publicCode: 'B-001',
    space: { id: 'space-1', name: 'Cancha Norte' },
    date: '2026-12-05',
    startTime: '18:00',
    endTime: '19:00',
    startsAt: '2026-12-05T23:00:00.000Z',
    endsAt: '2026-12-06T00:00:00.000Z',
    customer: { id: 'player-1', displayName: 'Ana Cliente', email: 'ana@test' },
    originalMinor: '110000',
    discountMinor: '10000',
    finalMinor: '100000',
    paymentMethod: 'cash',
    status: 'confirmed',
    currency: 'COP',
    ...overrides,
  };
}

const summary: MonthlyReportResponse['summary'] = {
  nonCancelled: {
    count: 3,
    amountMinor: '120000',
    byPaymentMethod: {
      cash: { count: 1, amountMinor: '30000' },
      transfer: { count: 1, amountMinor: '40000' },
      card: { count: 1, amountMinor: '50000' },
    },
  },
  cancelled: {
    count: 2,
    amountMinor: '35000',
    byPaymentMethod: {
      cash: { count: 1, amountMinor: '25000' },
      transfer: { count: 0, amountMinor: '0' },
      card: { count: 1, amountMinor: '10000' },
    },
  },
};

describe('recaudoReport', () => {
  it('convierte el resumen del servidor sin volver a sumar la lista', () => {
    const result = recaudoSummaryFromReport(summary);

    expect(result).toEqual({
      total: 1200,
      revenueCount: 3,
      cash: 300,
      cashCount: 1,
      transfer: 400,
      transferCount: 1,
      card: 500,
      cardCount: 1,
      cancelled: 350,
      cancelledCount: 2,
    });
  });

  it('filtra la lista sin tocar el resumen', () => {
    const rows = [
      booking({ id: 'a', paymentMethod: 'cash', status: 'confirmed' }),
      booking({ id: 'b', paymentMethod: 'card', status: 'cancelled' }),
    ];

    expect(filterReportBookings(rows, {})).toHaveLength(2);
    expect(
      filterReportBookings(rows, { status: 'cancelled' }).map((row) => row.id),
    ).toEqual(['b']);
    expect(
      filterReportBookings(rows, { paymentMethod: 'cash' }).map((row) => row.id),
    ).toEqual(['a']);
  });

  it('clientes fieles: por cantidad, sin canceladas y con el valor final', () => {
    const rows = [
      booking({ id: '1', customer: { id: 'p1', displayName: 'Ana', email: 'a@t' }, finalMinor: '100000' }),
      booking({ id: '2', customer: { id: 'p1', displayName: 'Ana', email: 'a@t' }, finalMinor: '150000' }),
      booking({ id: '3', customer: { id: 'p2', displayName: null, email: 'b@t' }, finalMinor: '900000' }),
      booking({
        id: '4',
        customer: { id: 'p3', displayName: 'Cancelada', email: 'c@t' },
        status: 'cancelled',
        finalMinor: '700000',
      }),
    ];

    const customers = loyalCustomers(rows, 'COP');

    expect(customers.map((customer) => customer.customerId)).toEqual(['p1', 'p2']);
    expect(customers[0]!.bookingsCount).toBe(2);
    expect(customers[0]!.totalMinor).toBe(250000n);
    expect(customers[1]!.displayName).toBeNull();
    expect(customers[1]!.email).toBe('b@t');
  });

  it('no suma al acumulado una reserva en otra moneda', () => {
    const customers = loyalCustomers(
      [
        booking({ id: '1', customer: { id: 'p1', displayName: 'Ana', email: 'a@t' }, finalMinor: '100000' }),
        // Cobrada en dólares: sumarla como pesos daría un total falso.
        booking({
          id: '2',
          customer: { id: 'p1', displayName: 'Ana', email: 'a@t' },
          finalMinor: '900000',
          currency: 'USD',
        }),
      ],
      'COP',
    );

    expect(customers).toHaveLength(1);
    expect(customers[0]!.bookingsCount).toBe(1);
    expect(customers[0]!.totalMinor).toBe(100000n);
  });

  it('desempata por valor cuando hay la misma cantidad de reservas', () => {
    const customers = loyalCustomers(
      [
        booking({ id: '1', customer: { id: 'p1', displayName: 'Uno', email: '1@t' }, finalMinor: '100' }),
        booking({ id: '2', customer: { id: 'p2', displayName: 'Dos', email: '2@t' }, finalMinor: '900' }),
      ],
      'COP',
    );

    expect(customers.map((customer) => customer.customerId)).toEqual(['p2', 'p1']);
  });

  it('arma las filas del Excel con la fecha y hora locales de la API', () => {
    const rows = reportMovementRows([
      booking({ id: 'vieja', startsAt: '2026-12-01T15:00:00.000Z', date: '2026-12-01', startTime: '10:00', endTime: '11:00' }),
      booking({ id: 'nueva', startsAt: '2026-12-09T15:00:00.000Z', date: '2026-12-09', startTime: '10:00', endTime: '11:00' }),
    ]);

    expect(rows.map((row) => row.date)).toEqual(['2026-12-09', '2026-12-01']);
    expect(rows[0]).toMatchObject({
      schedule: '10:00 – 11:00',
      court: 'Cancha Norte',
      client: 'Ana Cliente',
      amount: 1000,
      payment: 'Efectivo',
      status: 'Confirmada',
      code: 'B-001',
    });
  });

  it('usa el correo cuando el cliente no tiene nombre y tolera importes inválidos', () => {
    expect(
      customerLabel({ displayName: '  ', email: 'sin-nombre@test' }),
    ).toBe('sin-nombre@test');
    expect(minorValue('no-es-numero')).toBe(0n);
    expect(minorValue(null)).toBe(0n);
  });
});
