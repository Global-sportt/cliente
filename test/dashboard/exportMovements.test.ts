import {
  sampleData,
  courts,
  customers,
  booking,
  makeConfirmedRecaudoSummaryFromLedger,
  makeConfirmedRecaudoSummaryFromLedger2,
  makeConfirmedMovementRowsFromLedger,
  makeConfirmedMovementRowsFromLedger2,
  makeIdAndCode,
  makeBooking,
  makeMovementRows,
  makeLength,
  makeConfirmedMovementRows,
  makeConfirmedFilterMovements,
  makeFilterMovements,
  makeCancelledFilterMovements,
  makeFilterMovements2,
  makeMovementRows2,
  mockBId,
  mockPublicCode,
  mockDownloadRecaudoXlsx,
} from './mocks/exportMovements.mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Booking } from '../../src/api/venue';

import {
  downloadMovementsXlsx,
  downloadRecaudoXlsx,
  filterMovements,
  movementRows,
  movementRowsFromLedger,
  recaudoSummary,
  recaudoSummaryFromLedger,
} from '../../src/dashboard/exportMovements';

const { writeXlsxFile, toFile } = vi.hoisted(() => {
  const toFile = vi.fn().mockResolvedValue(undefined);
  const writeXlsxFile = vi.fn((..._args: unknown[]) => ({ toFile, toBlob: vi.fn() }));
  return { writeXlsxFile, toFile };
});

vi.mock('write-excel-file/browser', () => ({ default: writeXlsxFile }));

beforeEach(() => {
  writeXlsxFile.mockClear();
  toFile.mockClear();
});

describe('recaudoSummaryFromLedger', () => {
  it('suma cobrado y canceladas de las filas exportadas', () => {
    const summary = recaudoSummaryFromLedger(makeConfirmedRecaudoSummaryFromLedger());
    expect(summary.total).toBe(100);
    expect(summary.revenueCount).toBe(1);
    expect(summary.cancelled).toBe(50);
    expect(summary.cancelledCount).toBe(1);
  });

  it('desglosa recaudo por método e ignora pending y expired', () => {
    const summary = recaudoSummaryFromLedger(makeConfirmedRecaudoSummaryFromLedger2());

    expect(summary).toMatchObject({
      total: 600,
      revenueCount: 3,
      cash: 100,
      cashCount: 1,
      transfer: 200,
      transferCount: 1,
      card: 300,
      cardCount: 1,
      cancelled: 0,
      cancelledCount: 0,
    });
  });
});

describe('movementRowsFromLedger', () => {
  it('mapea una fila del ledger con hora local', () => {
    const [row] = movementRowsFromLedger(
      makeConfirmedMovementRowsFromLedger(),
      sampleData.americaBogota,
    );
    expect(row).toMatchObject({
      date: '2026-12-05',
      court: 'Cancha Norte',
      client: 'Ana',
      payment: 'Transferencia',
      amount: 50000,
      // Sin descuento, el original y el cobrado coinciden.
      discount: 0,
      baseAmount: 50000,
      code: 'BK1',
    });
  });

  it('conserva el descuento del ledger para distinguir original de cobrado', () => {
    const [row] = movementRowsFromLedger(
      makeConfirmedMovementRowsFromLedger2(),
      sampleData.americaBogota,
    );

    // 4.500.000 cobrados con 500.000 de descuento: el original no se pierde.
    expect(row.amount).toBe(45000);
    expect(row.discount).toBe(5000);
    expect(row.baseAmount).toBe(50000);
  });
});

describe('movementRows', () => {
  it('convierte a fecha y hora locales de la sede', () => {
    const [row] = movementRows([booking({})], courts, customers, sampleData.americaBogota);
    expect(row).toMatchObject({
      date: '2026-12-05',
      time: '18:30',
      court: 'Cancha Fútbol 5',
      client: 'Daniela Restrepo',
      status: 'Confirmada',
      payment: 'Efectivo',
      amount: 90000,
      currency: 'COP',
      code: 'MCK-000001',
    });
  });

  it('ordena de la reserva más reciente a la más antigua', () => {
    const rows = movementRows(
      [
        booking(makeIdAndCode() as Partial<Booking>),
        booking(makeBooking()),
      ],
      courts,
      customers,
      sampleData.americaBogota,
    );
    expect(rows[0]?.code).toBe('MCK-000001');
    expect(rows[0]?.date).toBe('2026-12-09');
  });

  it('usa un nombre genérico si el jugador no está en la lista', () => {
    const [row] = movementRows(
      makeMovementRows(),
      courts,
      customers,
      sampleData.americaBogota,
    );
    expect(row?.client).toBe('Jugador');
  });

  it('exporta 38 movimientos que suman 2.410.000 (caso Recaudo)', () => {
    const rows = Array.from(makeLength(), (_, index) =>
      booking({
        id: `b-${index}`,
        publicCode: `MCK-${1000 + index}`,
        totalMinor: index < 25 ? '60000' : '70000',
      }),
    );

    expect(movementRows(rows, courts, customers, sampleData.americaBogota)).toHaveLength(38);
    expect(recaudoSummary(rows).total).toBe(2_410_000);
  });

  it('filtra por fecha, pago y estado combinados', () => {
    const rows = movementRows(
      makeConfirmedMovementRows(),
      courts,
      customers,
      sampleData.americaBogota,
    );

    expect(
      filterMovements(rows, makeConfirmedFilterMovements()).map(
        (row) => row.code,
      ),
    ).toEqual(['A']);
    expect(filterMovements(rows, makeFilterMovements()).map((row) => row.code)).toEqual(['C']);
    expect(filterMovements(rows, makeCancelledFilterMovements()).map((row) => row.code)).toEqual(['B']);
  });

  it('devuelve vacío si la fecha no tiene movimientos', () => {
    const rows = movementRows([booking({})], courts, customers, sampleData.americaBogota);
    expect(filterMovements(rows, makeFilterMovements2())).toEqual([]);
  });

  it('genera el Excel de movimientos con la primera fila exportada', async () => {
    const rows = movementRows([booking({})], courts, customers, sampleData.americaBogota);

    await downloadMovementsXlsx(rows, sampleData.movimientosXlsx);

    expect(toFile).toHaveBeenCalledWith('movimientos.xlsx');
    expect(writeXlsxFile.mock.calls.at(-1)?.[0]).toEqual(rows);
    const options = writeXlsxFile.mock.calls.at(-1)?.[1] as {
      columns: Array<{ header: string; cell: (row: unknown) => unknown }>;
    };
    expect(options.columns).toHaveLength(9);
    expect(options.columns.map((column) => column.cell(rows[0]))).toEqual([
      '2026-12-05',
      '18:30',
      'Cancha Fútbol 5',
      'Daniela Restrepo',
      'Confirmada',
      'Efectivo',
      { value: 90000, type: Number, format: '#,##0' },
      'COP',
      'MCK-000001',
    ]);
  });

  it('ajusta los decimales del Excel a la moneda de cada fila', async () => {
    const rows = movementRows(
      [booking({ totalMinor: '12346', currency: 'KWD' })],
      courts,
      customers,
      sampleData.americaBogota,
    );

    await downloadMovementsXlsx(rows, sampleData.movimientosXlsx);

    const options = writeXlsxFile.mock.calls.at(-1)?.[1] as {
      columns: Array<{ header: string; cell: (row: unknown) => unknown }>;
    };
    expect(options.columns[6]?.cell(rows[0])).toEqual({
      value: 12.346,
      type: Number,
      format: '#,##0.000',
    });
  });

  it('exporta centavos sin perder precisión (10050 → 100,50)', () => {
    const rows = movementRows(
      makeMovementRows2(),
      courts,
      customers,
      sampleData.americaBogota,
    );

    expect(rows[0]?.amount).toBe(100.5);
    expect(recaudoSummary(makeMovementRows2()).total).toBe(100.5);
  });

  it.each([
    { status: 'confirmed' as const, total: sampleData.total, count: 2, cancelled: 0, cancelledCount: 0 },
    { status: 'cancelled' as const, total: sampleData.total2, count: 1, cancelled: 90000, cancelledCount: 1 },
  ])('genera Recaudo con las hojas Movimientos y Resumen ($status)', async ({
    status,
    total,
    count,
    cancelled,
    cancelledCount,
  }) => {
    const source = [booking({}), booking({ id: mockBId, publicCode: mockPublicCode, status })];
    const rows = movementRows(source, courts, customers, sampleData.americaBogota);
    const summary = recaudoSummary(source);

    await downloadRecaudoXlsx(rows, summary, mockDownloadRecaudoXlsx, 'COP');

    expect(toFile).toHaveBeenCalledWith('recaudo-club-2026-12-01-2026-12-05.xlsx');
    const sheets = writeXlsxFile.mock.calls.at(-1)?.[0] as Array<{
      sheet: string;
      data: unknown[][];
    }>;
    expect(sheets.map((sheet) => sheet.sheet)).toEqual(['Movimientos', 'Resumen']);
    expect(sheets[0]?.data[0]).toEqual([
      'Fecha',
      'Cancha',
      'Horario',
      'Cliente',
      'Valor',
      'Pago',
      'Estado',
    ]);
    expect(sheets[0]?.data).toHaveLength(3);
    expect(sheets[0]?.data[1]).toEqual([
      '2026-12-05',
      'Cancha Fútbol 5',
      '18:30 – 19:30',
      'Daniela Restrepo',
      { value: 90000, type: Number, format: '#,##0' },
      'Efectivo',
      'Confirmada',
    ]);
    expect(sheets[1]?.data.map((row) => row[0])).toEqual([
      'Concepto',
      'Total recaudado',
      'Efectivo',
      'Transferencia',
      'Tarjeta',
      'Canceladas',
    ]);
    expect(sheets[1]?.data[1]).toEqual([
      'Total recaudado',
      { value: total, type: Number, format: '#,##0' },
      count,
    ]);
    expect(sheets[1]?.data[2]).toEqual([
      'Efectivo',
      { value: total, type: Number, format: '#,##0' },
      count,
    ]);
    expect(sheets[1]?.data[5]).toEqual([
      'Canceladas',
      { value: cancelled, type: Number, format: '#,##0' },
      cancelledCount,
    ]);
  });
});
