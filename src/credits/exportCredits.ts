import type { Credit, CreditStatus } from '../api/credits';
import type { SheetData } from 'write-excel-file/browser';
import { dateInTimeZone } from '../dashboard/venueTime';
import { minorToPesosInput, sortCreditsNewestFirst } from './creditModel';

/**
 * Export de la cartera filtrada. La fila se arma con lo que devolvió la API
 * (todas las páginas del filtro), no con la página visible.
 */
export interface CreditExportRow {
  nationalId: string;
  customer: string;
  court: string;
  date: string;
  schedule: string;
  total: number;
  paid: number;
  balance: number;
  status: CreditStatus;
  statusLabel: string;
  created: string;
  closed: string;
  currency: string;
}

const STATUS_LABEL: Record<CreditStatus, string> = {
  open: 'Abierto',
  closed: 'Cerrado',
};

function day(instant: string | null, timeZone: string): string {
  if (!instant) return '';
  return dateInTimeZone(timeZone, new Date(instant));
}

function clock(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(new Date(instant));
}

export function creditExportRows(
  credits: readonly Credit[],
  timeZone: string,
): CreditExportRow[] {
  return sortCreditsNewestFirst(credits).map((credit) => ({
    nationalId: credit.debtorNationalId,
    customer: credit.customerName?.trim() || 'Sin nombre',
    court: credit.spaceName,
    date: day(credit.startsAt, timeZone),
    schedule: `${clock(credit.startsAt, timeZone)} – ${clock(credit.endsAt, timeZone)}`,
    total: Number(minorToPesosInput(credit.totalMinor)),
    paid: Number(minorToPesosInput(credit.paidMinor)),
    balance: Number(minorToPesosInput(credit.balanceMinor)),
    status: credit.status,
    statusLabel: STATUS_LABEL[credit.status],
    created: day(credit.createdAt, timeZone),
    closed: day(credit.closedAt, timeZone),
    currency: credit.currency,
  }));
}

export interface CreditExportSummary {
  total: number;
  paid: number;
  balance: number;
  count: number;
  openCount: number;
  closedCount: number;
}

export function creditExportSummary(
  credits: readonly Credit[],
): CreditExportSummary {
  let total = 0;
  let paid = 0;
  let balance = 0;
  let openCount = 0;
  let closedCount = 0;

  for (const credit of credits) {
    total += Number(minorToPesosInput(credit.totalMinor));
    paid += Number(minorToPesosInput(credit.paidMinor));
    balance += Number(minorToPesosInput(credit.balanceMinor));
    if (credit.status === 'closed') closedCount += 1;
    else openCount += 1;
  }

  return { total, paid, balance, count: credits.length, openCount, closedCount };
}

/**
 * Genera y descarga el .xlsx en el navegador; la librería se carga al hacer
 * clic para no pesar en la carga inicial del panel.
 */
export async function downloadCreditsXlsx(
  rows: readonly CreditExportRow[],
  summary: CreditExportSummary,
  fileName: string,
): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');

  const cartera: SheetData = [
    [
      'Cédula deudor',
      'Cliente',
      'Cancha',
      'Fecha',
      'Horario',
      'Total (COP)',
      'Abonado (COP)',
      'Saldo (COP)',
      'Estado',
      'Creado',
      'Cerrado',
    ],
    ...rows.map(
      (row): SheetData[number] => [
        row.nationalId,
        row.customer,
        row.court,
        row.date,
        row.schedule,
        { value: row.total, type: Number, format: '#,##0' },
        { value: row.paid, type: Number, format: '#,##0' },
        { value: row.balance, type: Number, format: '#,##0' },
        row.statusLabel,
        row.created,
        row.closed,
      ],
    ),
  ];

  const resumen: SheetData = [
    ['Concepto', 'Monto (COP)', 'Créditos'],
    ['Cartera total', { value: summary.total, type: Number, format: '#,##0' }, summary.count],
    ['Abonado', { value: summary.paid, type: Number, format: '#,##0' }, summary.count],
    ['Saldo pendiente', { value: summary.balance, type: Number, format: '#,##0' }, summary.count],
    ['Créditos abiertos', '', summary.openCount],
    ['Créditos cerrados', '', summary.closedCount],
  ];

  await writeXlsxFile([
    {
      sheet: 'Créditos',
      data: cartera,
      columns: [
        { width: 16 },
        { width: 26 },
        { width: 22 },
        { width: 12 },
        { width: 18 },
        { width: 14 },
        { width: 14 },
        { width: 14 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
      ],
    },
    {
      sheet: 'Resumen',
      data: resumen,
      columns: [{ width: 22 }, { width: 16 }, { width: 12 }],
    },
  ]).toFile(fileName);
}
