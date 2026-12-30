import { currencyExponent } from '../lib/money';
import type { PaymentLedgerEntry } from '../api/payments';
import type { Booking, BookingStatus, PaymentMethod } from '../api/venue';
import type { SheetData } from 'write-excel-file/browser';
import { PAYMENT_METHOD_LABEL, REVENUE_STATUSES, STATUS_LABEL, personName } from './bookingView';

export interface MovementRow {
  /** Día local de la sede (`YYYY-MM-DD`). */
  date: string;
  /** Hora local de inicio (`HH:MM`). */
  time: string;
  /** Hora local de fin (`HH:MM`). */
  endTime: string;
  /** Inicio – fin, en hora local. */
  schedule: string;
  court: string;
  client: string;
  status: string;
  payment: string;
  /** Códigos originales, para filtrar sin comparar textos traducidos. */
  statusCode: BookingStatus;
  paymentMethod: PaymentMethod;
  /** Unidades mayores (la API envía menores como string decimal). */
  amount: number;
  /** Descuento aplicado, en unidades mayores; `0` si no hubo código. */
  discount: number;
  /** Importe original (antes del descuento), en unidades mayores. */
  baseAmount: number;
  currency: string;
  code: string;
}

/** Cancha mínima que necesita el export (sirve para CourtItem y para fetchSpaces). */
export interface CourtRef {
  id: string;
  name: string;
}

/** Cliente mínimo que necesita el export (sirve para ambos clientes de la API). */
export interface CustomerRef {
  id: string;
  displayName: string | null;
  email: string;
}

/**
 * Filas del export de movimientos: una reserva por fila, de la más reciente a
 * la más antigua, con fecha y hora locales de la sede.
 */
export function movementRows(
  bookings: readonly Booking[],
  courts: readonly CourtRef[],
  customers: readonly CustomerRef[],
  timeZone: string,
): MovementRow[] {
  const courtById = new Map(courts.map((court) => [court.id, court.name]));
  const customerById = new Map(customers.map((customer) => [customer.id, customer]));
  const dateFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return [...bookings]
    .sort((left, right) => right.startsAt.localeCompare(left.startsAt))
    .map((booking) => {
      const startsAt = new Date(booking.startsAt);
      const endsAt = new Date(booking.endsAt);
      const customer = customerById.get(booking.playerId);
      const time = timeFormat.format(startsAt);
      const endTime = timeFormat.format(endsAt);
      return {
        date: dateFormat.format(startsAt),
        time,
        endTime,
        schedule: `${time} – ${endTime}`,
        court: courtById.get(booking.spaceId) ?? 'Cancha',
        client: personName(customer?.displayName, customer?.email, 'Jugador'),
        status: STATUS_LABEL[booking.status],
        payment: PAYMENT_METHOD_LABEL[booking.paymentMethod],
        statusCode: booking.status,
        paymentMethod: booking.paymentMethod,
        amount: Number(booking.totalMinor) / 10 ** currencyExponent(booking.currency),
        // La reserva trae `discountMinor` cuando aplicó un código; el importe
        // original se reconstruye sumándolo al cobrado.
        discount: Number(booking.discountMinor ?? 0) / 10 ** currencyExponent(booking.currency),
        baseAmount:
          (Number(booking.totalMinor) + Number(booking.discountMinor ?? 0)) /
          10 ** currencyExponent(booking.currency),
        currency: booking.currency,
        code: booking.publicCode,
      };
    });
}

/** Filas de export desde el ledger de recaudo (misma forma que {@link movementRows}). */
export function movementRowsFromLedger(
  entries: readonly PaymentLedgerEntry[],
  timeZone: string,
): MovementRow[] {
  const dateFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return [...entries]
    .sort((left, right) => right.startsAt.localeCompare(left.startsAt))
    .map((entry) => {
      const startsAt = new Date(entry.startsAt);
      const endsAt = new Date(entry.endsAt);
      const time = timeFormat.format(startsAt);
      const endTime = timeFormat.format(endsAt);
      return {
        date: dateFormat.format(startsAt),
        time,
        endTime,
        schedule: `${time} – ${endTime}`,
        court: entry.espacio.name,
        client: personName(entry.jugador.displayName, undefined, 'Jugador'),
        status: STATUS_LABEL[entry.status],
        payment: PAYMENT_METHOD_LABEL[entry.paymentMethod],
        statusCode: entry.status,
        paymentMethod: entry.paymentMethod,
        amount: Number(entry.totalMinor) / 10 ** currencyExponent(entry.currency),
        // `discountMinor` viaja siempre (`'0'` sin código): el ledger conserva
        // el importe original y el cobrado, sin recalcular nada en el cliente.
        discount: Number(entry.discountMinor) / 10 ** currencyExponent(entry.currency),
        baseAmount:
          (Number(entry.totalMinor) + Number(entry.discountMinor)) /
          10 ** currencyExponent(entry.currency),
        currency: entry.currency,
        code: entry.publicCode,
      };
    });
}

export interface MovementFilters {
  /** Día local (`YYYY-MM-DD`); vacío o ausente = todos. */
  date?: string;
  payment?: PaymentMethod | 'all';
  status?: BookingStatus | 'all';
}

/** Filtro combinado (AND) de fecha, pago y estado. */
export function filterMovements(
  rows: readonly MovementRow[],
  filters: MovementFilters,
): MovementRow[] {
  return rows.filter(
    (row) =>
      (!filters.date || row.date === filters.date) &&
      (!filters.payment || filters.payment === 'all' || row.paymentMethod === filters.payment) &&
      (!filters.status || filters.status === 'all' || row.statusCode === filters.status),
  );
}

export interface RecaudoSummary {
  total: number;
  revenueCount: number;
  cash: number;
  cashCount: number;
  transfer: number;
  transferCount: number;
  card: number;
  cardCount: number;
  cancelled: number;
  cancelledCount: number;
}

/** Totales del recaudo en unidades mayores, con las mismas reglas de la página. */
export function recaudoSummary(bookings: readonly Booking[]): RecaudoSummary {
  const summary: RecaudoSummary = {
    total: 0,
    revenueCount: 0,
    cash: 0,
    cashCount: 0,
    transfer: 0,
    transferCount: 0,
    card: 0,
    cardCount: 0,
    cancelled: 0,
    cancelledCount: 0,
  };

  for (const booking of bookings) {
    const amount = Number(booking.totalMinor) / 10 ** currencyExponent(booking.currency);
    if (booking.status === 'cancelled') {
      summary.cancelled += amount;
      summary.cancelledCount += 1;
      continue;
    }
    if (!REVENUE_STATUSES.has(booking.status)) continue;

    summary.total += amount;
    summary.revenueCount += 1;
    if (booking.paymentMethod === 'cash') {
      summary.cash += amount;
      summary.cashCount += 1;
    } else if (booking.paymentMethod === 'transfer') {
      summary.transfer += amount;
      summary.transferCount += 1;
    } else {
      summary.card += amount;
      summary.cardCount += 1;
    }
  }

  return summary;
}

/** Totales a partir del ledger exportado (misma instantánea que las filas). */
export function recaudoSummaryFromLedger(
  entries: readonly PaymentLedgerEntry[],
): RecaudoSummary {
  const summary: RecaudoSummary = {
    total: 0,
    revenueCount: 0,
    cash: 0,
    cashCount: 0,
    transfer: 0,
    transferCount: 0,
    card: 0,
    cardCount: 0,
    cancelled: 0,
    cancelledCount: 0,
  };

  for (const entry of entries) {
    const amount = Number(entry.totalMinor) / 10 ** currencyExponent(entry.currency);
    if (entry.status === 'cancelled') {
      summary.cancelled += amount;
      summary.cancelledCount += 1;
      continue;
    }
    if (!REVENUE_STATUSES.has(entry.status)) continue;

    summary.total += amount;
    summary.revenueCount += 1;
    if (entry.paymentMethod === 'cash') {
      summary.cash += amount;
      summary.cashCount += 1;
    } else if (entry.paymentMethod === 'transfer') {
      summary.transfer += amount;
      summary.transferCount += 1;
    } else {
      summary.card += amount;
      summary.cardCount += 1;
    }
  }

  return summary;
}

/** Formato numérico de Excel con los decimales de la moneda del importe. */
function amountFormat(currency: string): string {
  const decimals = currencyExponent(currency);
  return decimals > 0 ? `#,##0.${'0'.repeat(decimals)}` : '#,##0';
}

/** Genera y descarga el .xlsx en el navegador; la librería se carga al hacer clic. */
export async function downloadMovementsXlsx(
  rows: readonly MovementRow[],
  fileName: string,
): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const columns = [
    { header: 'Fecha', width: 12, cell: (row: MovementRow) => row.date },
    { header: 'Hora', width: 10, cell: (row: MovementRow) => row.time },
    { header: 'Cancha', width: 24, cell: (row: MovementRow) => row.court },
    { header: 'Cliente', width: 26, cell: (row: MovementRow) => row.client },
    { header: 'Estado', width: 16, cell: (row: MovementRow) => row.status },
    { header: 'Pago', width: 14, cell: (row: MovementRow) => row.payment },
    {
      header: 'Valor',
      width: 14,
      cell: (row: MovementRow) => ({
        value: row.amount,
        type: Number,
        format: amountFormat(row.currency),
      }),
    },
    { header: 'Moneda', width: 9, cell: (row: MovementRow) => row.currency },
    { header: 'Código', width: 16, cell: (row: MovementRow) => row.code },
  ];
  await writeXlsxFile([...rows], { columns }).toFile(fileName);
}

/**
 * Export de Recaudo: hoja "Movimientos" con las columnas de la tabla y hoja
 * "Resumen" con los totales del periodo.
 */
export async function downloadRecaudoXlsx(
  rows: readonly MovementRow[],
  summary: RecaudoSummary,
  fileName: string,
  currency: string,
): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const summaryFormat = amountFormat(currency);

  const movements: SheetData = [
    ['Fecha', 'Cancha', 'Horario', 'Cliente', 'Valor', 'Pago', 'Estado'],
    ...rows.map((row): SheetData[number] => [
      row.date,
      row.court,
      row.schedule,
      row.client,
      { value: row.amount, type: Number, format: amountFormat(row.currency) },
      row.payment,
      row.status,
    ]),
  ];

  const resumen: SheetData = [
    ['Concepto', 'Monto', 'Reservas'],
    ['Total recaudado', { value: summary.total, type: Number, format: summaryFormat }, summary.revenueCount],
    ['Efectivo', { value: summary.cash, type: Number, format: summaryFormat }, summary.cashCount],
    ['Transferencia', { value: summary.transfer, type: Number, format: summaryFormat }, summary.transferCount],
    ['Tarjeta', { value: summary.card, type: Number, format: summaryFormat }, summary.cardCount],
    ['Canceladas', { value: summary.cancelled, type: Number, format: summaryFormat }, summary.cancelledCount],
  ];

  await writeXlsxFile([
    {
      sheet: 'Movimientos',
      data: movements,
      columns: [12, 24, 18, 26, 14, 14, 16].map((width) => ({ width })),
    },
    {
      sheet: 'Resumen',
      data: resumen,
      columns: [{ width: 22 }, { width: 16 }, { width: 12 }],
    },
  ]).toFile(fileName);
}
