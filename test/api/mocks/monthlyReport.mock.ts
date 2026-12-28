export const mockMonth = '2026-12';

export const makePeriod = () => ({
  from: '2026-12-01',
  to: '2026-12-31',
  timezone: 'America/Bogota',
  currency: 'COP' as const,
});

export const makeSummary = () => ({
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
});

export const makeConfirmedBookings = () => ([
  {
    id: 'b1',
    publicCode: 'B-001',
    space: { id: 'space-1', name: 'Cancha Norte' },
    date: '2026-12-05',
    startTime: '18:00',
    endTime: '19:00',
    startsAt: '2026-12-05T23:00:00.000Z',
    endsAt: '2026-12-06T00:00:00.000Z',
    customer: {
      id: 'player-1',
      displayName: 'Ana Cliente',
      email: 'ana@example.test',
    },
    originalMinor: '30000',
    discountMinor: '0',
    finalMinor: '30000',
    paymentMethod: 'cash' as const,
    status: 'confirmed' as const,
    currency: 'COP' as const,
  },
]);

export const mockEstablishmentId = 'est-1';

export const makeReportForbiddenError = () => ({
  status: 403,
  data: {
    status: 403,
    code: 'REPORT_FORBIDDEN' as const,
    message: 'El resumen mensual está disponible solo para el dueño de la sede.',
  },
});
