import type { MonthlyReportBooking, MonthlyReportResponse } from '../../../src/api/monthlyReport';

function booking(
  month: string,
  index: number,
  id: string,
  status: MonthlyReportBooking['status'],
  paymentMethod: MonthlyReportBooking['paymentMethod'],
  finalMinor: string,
  customerName: string,
  extra: Partial<MonthlyReportBooking> = {},
): MonthlyReportBooking {
  const date = `${month}-${String(index).padStart(2, '0')}`;
  return {
    id,
    publicCode: `R-${id}`,
    space: { id: 'space-1', name: 'Cancha Norte' },
    date,
    startTime: '18:00',
    endTime: '19:00',
    startsAt: `${date}T23:00:00.000Z`,
    endsAt: `${date}T00:00:00.000Z`,
    customer: {
      id: `player-${customerName}`,
      displayName: customerName,
      email: `${customerName.replace(/\s+/g, '.')}@example.test`,
    },
    originalMinor: finalMinor,
    discountMinor: '0',
    finalMinor,
    paymentMethod,
    status,
    currency: 'COP',
    ...extra,
  };
}

export function reportFor(
  month: string,
  overrides: Partial<MonthlyReportResponse> = {},
): MonthlyReportResponse {
  const bookings: MonthlyReportBooking[] = [
    booking(month, 3, 'cancelled-13', 'cancelled', 'card', '700000', 'Cliente 13'),
    ...Array.from({ length: 11 }, (_, index) =>
      booking(
        month,
        4 + index,
        `cash-${index + 1}`,
        'confirmed',
        'cash',
        '1000000',
        `Cliente ${String(index + 1).padStart(2, '0')}`,
        index === 4
          ? { originalMinor: '1100000', discountMinor: '100000' }
          : {},
      ),
    ),
    booking(month, 15, 'transfer-12', 'completed', 'transfer', '500000', 'Cliente 12'),
    booking(month, 16, 'card-14', 'no_show', 'card', '300000', 'Cliente 14'),
    booking(month, 17, 'cash-1b', 'confirmed', 'cash', '1000000', 'Cliente 01'),
  ];

  return {
    month,
    period: {
      from: `${month}-01`,
      to: `${month}-31`,
      timezone: 'America/Bogota',
      currency: 'COP',
    },
    summary: {
      nonCancelled: {
        count: 14,
        amountMinor: '12800000',
        byPaymentMethod: {
          cash: { count: 12, amountMinor: '12000000' },
          transfer: { count: 1, amountMinor: '500000' },
          card: { count: 1, amountMinor: '300000' },
        },
      },
      cancelled: {
        count: 1,
        amountMinor: '700000',
        byPaymentMethod: {
          cash: { count: 0, amountMinor: '0' },
          transfer: { count: 0, amountMinor: '0' },
          card: { count: 1, amountMinor: '700000' },
        },
      },
    },
    bookings,
    ...overrides,
  };
}

export function money(minor: number): RegExp {
  const digits = new Intl.NumberFormat('es-CO', {
    maximumFractionDigits: 0,
  }).format(minor / 100);
  return new RegExp(`\\$\\s${digits.replace(/\./g, '\\.')}`);
}

export const makeActiveMemberships = () => ([
  { id: 'est-1', name: 'Cancha Norte', status: 'active' as const },
  { id: 'est-2', name: 'Club Sur', status: 'active' as const },
]);

export const mockSlug = 'sede';

export const mockCreatedAt = '2026-01-01T00:00:00.000Z';

export const makeEstadoInput = () => ({
  target: { value: 'cancelled' },
});

export const makePagoInput = () => ({ target: { value: 'cash' } });

export const makeInput = () => ({ target: { value: 'PENDING' } });

export const makeInput2 = () => ({ target: { value: '2099-01' } });

export const makeEstablecimientoInput = () => ({
  target: { value: 'est-2' },
});

export const makeReportForbiddenError = () => ({
  status: 403,
  code: 'REPORT_FORBIDDEN' as const,
  message: 'El resumen mensual está disponible solo para el dueño de la sede.',
});

export const sampleData = {
  americaBogota: 'America/Bogota',
  currency: 'COP',
  status: 'active',
} as const;
