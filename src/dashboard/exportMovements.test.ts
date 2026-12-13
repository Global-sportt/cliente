import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaymentLedgerEntry } from '../api/payments';
import type { Booking, EstablishmentCustomer } from '../api/venue';
import type { CourtItem } from './model';
import {
  downloadMovementsXlsx,
  downloadRecaudoXlsx,
  filterMovements,
  movementRows,
  movementRowsFromLedger,
  recaudoSummary,
  recaudoSummaryFromLedger,
} from './exportMovements';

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

const courts = [
  {
    id: 'space-1',
    name: 'Cancha Fútbol 5',
    slug: 'futbol-5',
    sport: 'futbol5',
    surface: 'sintetica',
    priceMinor: '9000000',
  },
] as unknown as CourtItem[];

const customers = [
  {
    id: 'player-1',
    displayName: 'Daniela Restrepo',
    email: 'daniela@mock.test',
    bookingsCount: 12,
    lastBookingAt: '2026-12-05T18:00:00.000Z',
  },
] as EstablishmentCustomer[];

function ledgerEntry(
  overrides: Partial<PaymentLedgerEntry> &
    Pick<PaymentLedgerEntry, 'status' | 'paymentMethod' | 'totalMinor'>,
): PaymentLedgerEntry {
  return {
    bookingId: 'b1',
    publicCode: 'BK1',
    espacio: { id: 's1', name: 'Cancha' },
    jugador: { id: 'u1', displayName: 'Ana' },
    startsAt: '2026-11-10T15:00:00.000Z',
    endsAt: '2026-11-10T16:00:00.000Z',
    // El ledger envía el descuento siempre (`'0'` sin código).
    discountMinor: '0',
    currency: 'COP',
    cancelledAt: null,
    ...overrides,
  };
}

function booking(overrides: Partial<Booking>): Booking {
  return {
    id: 'b-1',
    publicCode: 'MCK-000001',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'player-1',
    createdByUserId: 'user-1',
    startsAt: '2026-12-05T23:30:00.000Z',
    endsAt: '2026-12-06T00:30:00.000Z',
    status: 'confirmed',
    paymentMethod: 'cash',
    totalMinor: '9000000',
    discountMinor: '0',
        currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    ...overrides,
  } as Booking;
}

describe('recaudoSummaryFromLedger', () => {
  it('suma cobrado y canceladas de las filas exportadas', () => {
    const summary = recaudoSummaryFromLedger([
      {
        bookingId: 'b1',
        publicCode: 'BK1',
        espacio: { id: 's1', name: 'Cancha' },
        jugador: { id: 'u1', displayName: 'Ana' },
        startsAt: '2026-11-10T15:00:00.000Z',
        endsAt: '2026-11-10T16:00:00.000Z',
        status: 'confirmed',
        paymentMethod: 'cash',
        totalMinor: '10000',
        discountMinor: '0',
        currency: 'COP',
        cancelledAt: null,
      },
      {
        bookingId: 'b2',
        publicCode: 'BK2',
        espacio: { id: 's1', name: 'Cancha' },
        jugador: { id: 'u2', displayName: null },
        startsAt: '2026-11-11T15:00:00.000Z',
        endsAt: '2026-11-11T16:00:00.000Z',
        status: 'cancelled',
        paymentMethod: 'cash',
        totalMinor: '5000',
        discountMinor: '0',
        currency: 'COP',
        cancelledAt: '2026-11-09T12:00:00.000Z',
      },
    ]);
    expect(summary.total).toBe(100);
    expect(summary.revenueCount).toBe(1);
    expect(summary.cancelled).toBe(50);
    expect(summary.cancelledCount).toBe(1);
  });

  it('desglosa recaudo por método e ignora pending y expired', () => {
    const summary = recaudoSummaryFromLedger([
      ledgerEntry({
        bookingId: 'cash-1',
        status: 'confirmed',
        paymentMethod: 'cash',
        totalMinor: '10000',
      }),
      ledgerEntry({
        bookingId: 'xfer-1',
        status: 'completed',
        paymentMethod: 'transfer',
        totalMinor: '20000',
      }),
      ledgerEntry({
        bookingId: 'card-1',
        status: 'checked_in',
        paymentMethod: 'card',
        totalMinor: '30000',
      }),
      ledgerEntry({
        bookingId: 'pend-1',
        status: 'pending_payment',
        paymentMethod: 'cash',
        totalMinor: '999900',
      }),
      ledgerEntry({
        bookingId: 'exp-1',
        status: 'expired',
        paymentMethod: 'transfer',
        totalMinor: '888800',
      }),
    ]);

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
      [
        {
          bookingId: 'b1',
          publicCode: 'BK1',
          espacio: { id: 's1', name: 'Cancha Norte' },
          jugador: { id: 'u1', displayName: 'Ana' },
          startsAt: '2026-12-05T23:30:00.000Z',
          endsAt: '2026-12-06T00:30:00.000Z',
          status: 'confirmed',
          paymentMethod: 'transfer',
          totalMinor: '5000000',
          discountMinor: '0',
          currency: 'COP',
          cancelledAt: null,
        },
      ],
      'America/Bogota',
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
      [
        {
          bookingId: 'b9',
          publicCode: 'BK9',
          espacio: { id: 's1', name: 'Cancha Norte' },
          jugador: { id: 'u9', displayName: 'Ana' },
          startsAt: '2026-12-05T23:30:00.000Z',
          endsAt: '2026-12-06T00:30:00.000Z',
          status: 'confirmed',
          paymentMethod: 'cash',
          totalMinor: '4500000',
          discountMinor: '500000',
          currency: 'COP',
          cancelledAt: null,
        },
      ],
      'America/Bogota',
    );

    // 4.500.000 cobrados con 500.000 de descuento: el original no se pierde.
    expect(row.amount).toBe(45000);
    expect(row.discount).toBe(5000);
    expect(row.baseAmount).toBe(50000);
  });
});

describe('movementRows', () => {
  it('convierte a fecha y hora locales de la sede', () => {
    const [row] = movementRows([booking({})], courts, customers, 'America/Bogota');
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
        booking({ id: 'old', code: 'MCK-1', startsAt: '2026-12-01T15:00:00.000Z' } as Partial<Booking>),
        booking({ id: 'new', startsAt: '2026-12-09T15:00:00.000Z' }),
      ],
      courts,
      customers,
      'America/Bogota',
    );
    expect(rows[0]?.code).toBe('MCK-000001');
    expect(rows[0]?.date).toBe('2026-12-09');
  });

  it('usa un nombre genérico si el jugador no está en la lista', () => {
    const [row] = movementRows(
      [booking({ playerId: 'player-x' })],
      courts,
      customers,
      'America/Bogota',
    );
    expect(row?.client).toBe('Jugador');
  });

  it('exporta 38 movimientos que suman 2.410.000 (caso Recaudo)', () => {
    const rows = Array.from({ length: 38 }, (_, index) =>
      booking({
        id: `b-${index}`,
        publicCode: `MCK-${1000 + index}`,
        totalMinor: index < 25 ? '6000000' : '7000000',
      }),
    );

    expect(movementRows(rows, courts, customers, 'America/Bogota')).toHaveLength(38);
    expect(recaudoSummary(rows).total).toBe(2_410_000);
  });

  it('filtra por fecha, pago y estado combinados', () => {
    const rows = movementRows(
      [
        booking({
          id: 'a',
          publicCode: 'A',
          startsAt: '2026-12-05T15:00:00.000Z',
          paymentMethod: 'cash',
          status: 'confirmed',
        }),
        booking({
          id: 'b',
          publicCode: 'B',
          startsAt: '2026-12-05T16:00:00.000Z',
          paymentMethod: 'cash',
          status: 'cancelled',
        }),
        booking({
          id: 'c',
          publicCode: 'C',
          startsAt: '2026-12-05T17:00:00.000Z',
          paymentMethod: 'card',
          status: 'confirmed',
        }),
        booking({
          id: 'd',
          publicCode: 'D',
          startsAt: '2026-12-06T15:00:00.000Z',
          paymentMethod: 'cash',
          status: 'confirmed',
        }),
      ],
      courts,
      customers,
      'America/Bogota',
    );

    expect(
      filterMovements(rows, { date: '2026-12-05', payment: 'cash', status: 'confirmed' }).map(
        (row) => row.code,
      ),
    ).toEqual(['A']);
    expect(filterMovements(rows, { payment: 'card' }).map((row) => row.code)).toEqual(['C']);
    expect(filterMovements(rows, { status: 'cancelled' }).map((row) => row.code)).toEqual(['B']);
  });

  it('devuelve vacío si la fecha no tiene movimientos', () => {
    const rows = movementRows([booking({})], courts, customers, 'America/Bogota');
    expect(filterMovements(rows, { date: '2026-12-07' })).toEqual([]);
  });

  it('genera el Excel de movimientos con la primera fila exportada', async () => {
    const rows = movementRows([booking({})], courts, customers, 'America/Bogota');

    await downloadMovementsXlsx(rows, 'movimientos.xlsx');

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
      { value: 90000, type: Number, format: '#,##0.00' },
      'COP',
      'MCK-000001',
    ]);
  });

  it('exporta centavos sin perder precisión (10050 → 100,50)', () => {
    const rows = movementRows(
      [booking({ totalMinor: '10050' })],
      courts,
      customers,
      'America/Bogota',
    );

    expect(rows[0]?.amount).toBe(100.5);
    expect(recaudoSummary([booking({ totalMinor: '10050' })]).total).toBe(100.5);
  });

  it.each([
    { status: 'confirmed' as const, total: 180000, count: 2, cancelled: 0, cancelledCount: 0 },
    { status: 'cancelled' as const, total: 90000, count: 1, cancelled: 90000, cancelledCount: 1 },
  ])('genera Recaudo con las hojas Movimientos y Resumen ($status)', async ({
    status,
    total,
    count,
    cancelled,
    cancelledCount,
  }) => {
    const source = [booking({}), booking({ id: 'b-2', publicCode: 'MCK-2', status })];
    const rows = movementRows(source, courts, customers, 'America/Bogota');
    const summary = recaudoSummary(source);

    await downloadRecaudoXlsx(rows, summary, 'recaudo-club-2026-12-01-2026-12-05.xlsx');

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
      { value: 90000, type: Number, format: '#,##0.00' },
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
      { value: total, type: Number, format: '#,##0.00' },
      count,
    ]);
    expect(sheets[1]?.data[2]).toEqual([
      'Efectivo',
      { value: total, type: Number, format: '#,##0.00' },
      count,
    ]);
    expect(sheets[1]?.data[5]).toEqual([
      'Canceladas',
      { value: cancelled, type: Number, format: '#,##0.00' },
      cancelledCount,
    ]);
  });
});
