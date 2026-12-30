import {
  sampleData,
  summary,
  makeConfirmedRows,
  makeCancelledFilterReportBookings,
  makeFilterReportBookings,
  makeCancelledRows,
  makeLoyalCustomers,
  makeLoyalCustomers2,
  makeReportMovementRows,
  makeCustomerLabel,
} from './mocks/recaudoReport.mock';
import { describe, expect, it } from 'vitest';

import {
  customerLabel,
  filterReportBookings,
  loyalCustomers,
  minorValue,
  recaudoSummaryFromReport,
  reportMovementRows,
} from '../../src/dashboard/recaudoReport';

describe('recaudoReport', () => {
  it('convierte el resumen del servidor sin volver a sumar la lista', () => {
    const result = recaudoSummaryFromReport(summary, 'COP');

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

  it('escala el resumen con la moneda del reporte', () => {
    const result = recaudoSummaryFromReport(summary, 'USD');

    expect(result.total).toBe(12);
    expect(result.cash).toBe(3);
    expect(result.transfer).toBe(4);
    expect(result.card).toBe(5);
    expect(result.cancelled).toBe(3.5);
  });

  it('filtra la lista sin tocar el resumen', () => {
    const rows = makeConfirmedRows();

    expect(filterReportBookings(rows, {})).toHaveLength(2);
    expect(
      filterReportBookings(rows, makeCancelledFilterReportBookings()).map((row) => row.id),
    ).toEqual(['b']);
    expect(
      filterReportBookings(rows, makeFilterReportBookings()).map((row) => row.id),
    ).toEqual(['a']);
  });

  it('clientes fieles: por cantidad, sin canceladas y con el valor final', () => {
    const rows = makeCancelledRows();

    const customers = loyalCustomers(rows, sampleData.currencyCOP);

    expect(customers.map((customer) => customer.customerId)).toEqual(['p1', 'p2']);
    expect(customers[0]!.bookingsCount).toBe(2);
    expect(customers[0]!.totalMinor).toBe(2500n);
    expect(customers[1]!.displayName).toBeNull();
    expect(customers[1]!.email).toBe('b@t');
  });

  it('no suma al acumulado una reserva en otra moneda', () => {
    const customers = loyalCustomers(
      makeLoyalCustomers(),
      sampleData.currencyCOP,
    );

    expect(customers).toHaveLength(1);
    expect(customers[0]!.bookingsCount).toBe(1);
    expect(customers[0]!.totalMinor).toBe(1000n);
  });

  it('desempata por valor cuando hay la misma cantidad de reservas', () => {
    const customers = loyalCustomers(
      makeLoyalCustomers2(),
      sampleData.currencyCOP,
    );

    expect(customers.map((customer) => customer.customerId)).toEqual(['p2', 'p1']);
  });

  it('arma las filas del Excel con la fecha y hora locales de la API', () => {
    const rows = reportMovementRows(makeReportMovementRows());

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
      customerLabel(makeCustomerLabel()),
    ).toBe('sin-nombre@test');
    expect(minorValue(sampleData.noEsNumero)).toBe(0n);
    expect(minorValue(null)).toBe(0n);
  });
});
