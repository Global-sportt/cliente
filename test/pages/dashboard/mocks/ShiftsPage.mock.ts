import { type ShiftClose } from '../../../../src/api/shifts';
import type { Agenda, EstablishmentMembership } from '../../../../src/api/venue';

function membership(userId: string, name: string): EstablishmentMembership {
  return {
    id: `membership-${userId}`,
    userId,
    establishmentId: 'est-1',
    status: 'active',
    user: { email: `${userId}@sede.test`, displayName: name },
    groups: [{ slug: 'staff', name: 'staff' }],
  };
}

export function closeSnapshot(overrides: Partial<ShiftClose> = {}): ShiftClose {
  return {
    id: 'close-1',
    closedAt: '2026-12-05T23:00:00.000Z',
    closedByUserId: 'user-dora',
    responsibleUserId: 'user-leo',
    reopenedAt: null,
    reopenedByUserId: null,
    bookingsCount: 3,
    noShowCount: 1,
    cancelledCount: 2,
    totalMinor: '75000',
    adjustmentsTotalMinor: '-5000',
    currency: 'COP',
    openingCashMinor: '0',
    cashSalesMinor: '50000',
    withdrawalsTotalMinor: '0',
    refundsTotalMinor: '0',
    shiftTotalMinor: '75000',
    profitMinor: '75000',
    expectedCashMinor: '45000',
    countedCashMinor: '45000',
    cashDifferenceMinor: '0',
    paymentTotals: [
      { paymentMethod: 'cash', bookingsCount: 2, totalMinor: '50000' },
      { paymentMethod: 'transfer', bookingsCount: 1, totalMinor: '25000' },
    ],
    adjustments: [{ paymentMethod: 'cash', amountMinor: '-5000', reason: 'Devolución' }],
    ...overrides,
  };
}

export function agenda(): Agenda {
  return {
    date: '2026-12-05',
    timezone: 'America/Bogota',
    currency: 'COP',
    spaces: [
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
            status: 'confirmed',
            totalMinor: '50000',
            currency: 'COP',
            player: { id: 'p-1', displayName: 'Leo', email: 'leo@test.co' },
            space: { id: 'space-1', name: 'Cancha 1', slug: 'cancha-1' },
          },
          {
            id: 'b-2',
            publicCode: 'R-2',
            startsAt: '2026-12-05T18:00:00.000Z',
            endsAt: '2026-12-05T19:00:00.000Z',
            status: 'cancelled',
            totalMinor: '90000',
            currency: 'COP',
            player: { id: 'p-2', displayName: 'Mara', email: 'mara@test.co' },
            space: { id: 'space-1', name: 'Cancha 1', slug: 'cancha-1' },
          },
        ],
      },
    ],
    totals: {
      bookings: 2,
      revenueMinor: '50000',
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

export const mockEstablishmentId = 'est-1';

export const mockToday = '2026-12-05';

export const makeMemberships = () => [
  membership('user-ana', 'Ana Dueña'),
  membership('user-leo', 'Leo Staff'),
];

export const mockShiftId = 'shift-1';

export const mockShiftId2 = 'shift-2';

export const makeWithdrawalResponse = () => ({
  id: 'w-1',
  amountMinor: '10000',
  withdrawnAt: '2026-12-05T16:00:00.000Z',
  recordedByUserId: 'user-ana',
  withdrawnByUserId: null,
  withdrawnByName: 'Caja',
});

export const mockStartsAt = '2026-12-05T13:00:00.000Z';

export const mockEndsAt = '2026-12-05T17:00:00.000Z';

export const mockResponsibleUserId = 'user-ana';

export const mockOpenedAt = '2026-12-04T12:00:00.000Z';

export const mockOpenedByUserId = 'user-dora';

export const mockStartsAt2 = '2026-12-05T18:00:00.000Z';

export const mockEndsAt2 = '2026-12-05T22:00:00.000Z';

export const mockResponsibleUserId2 = 'user-leo';

export const mockClosedAt = '2026-12-05T23:00:00.000Z';

export const makeOpenShift = () => ({ closes: [closeSnapshot({ reopenedAt: '2026-12-05T23:10:00Z' })] });

export const mockEstablishmentId2 = 'est-2';

export const mockList = '2026-11-06';

export const makeClosedShift = () => ({ id: 'shift-other', establishmentId: 'est-2' });

export const makeOpenClosedShift = () => ({
  status: 'open' as const,
  closedAt: null,
  closedByUserId: null,
  closes: [closeSnapshot({ reopenedAt: '2026-12-05T23:10:00.000Z' })],
});

export const makeForbiddenError = () => ({ status: 403, code: 'FORBIDDEN' as const, message: 'Acceso denegado.' });

export const makeEfectivoContadoInput = () => ({
  target: { value: '45.000' },
});

export const makeInicioInput = () => ({
  target: { value: '20:00' },
});

export const makeFinInput = () => ({
  target: { value: '18:00' },
});

export const makeResponsableInput = () => ({
  target: { value: 'user-leo' },
});

export const makeFinInput2 = () => ({
  target: { value: '23:00' },
});

export const makeCajaInicialInput = () => ({
  target: { value: '50.000' },
});

export const makeShiftOverlapError = () => ({
  status: 409,
  code: 'SHIFT_OVERLAP' as const,
  message: 'El turno se solapa con otro turno abierto de la sede o del responsable.',
});

export const makeRetiroInput = () => ({
  target: { value: '10.000' },
});

export const makeQuienRetiraInput = () => ({
  target: { value: 'Caja' },
});

export const makeClosedShift2 = () => ({
  id: 'shift-3',
  date: '2026-12-04',
  closes: [
    closeSnapshot({
      id: 'close-2',
      closedAt: '2026-12-04T23:00:00.000Z',
      reopenedAt: '2026-12-05T10:00:00.000Z',
    }),
  ],
});

export const makeDesdeInput = () => ({
  target: { value: '12:00' },
});

export const makeHastaInput = () => ({
  target: { value: '14:00' },
});

export const sampleData = {
  status: 'open',
  status2: 'closed',
  panelTurnosRoute: '/panel/turnos',
  panelTurnosRoute2: '/panel/turnos?sede=est-2&turno=shift-2',
  panelTurnosRoute3: '/panel/turnos?sede=est-1&turno=shift-2',
  sinCierre: 'Sin cierre',
} as const;

export const usdShiftCase = {
  currency: 'USD', openingMinor: 5000000, withdrawalMinor: 1000000,
  countMinor: 4500000, displayMinor: '12345', display: '$ 123,45',
};
