import type { Agenda } from '../../../../src/api/venue';

export function agendaForDay(day: string): Agenda {
  return {
    date: day,
    timezone: 'America/Bogota',
    currency: 'COP',
    spaces: [
      {
        id: 'space-1',
        name: 'Cancha Norte',
        slug: 'norte',
        bookings: [
          {
            id: 'bk-1',
            publicCode: 'R-1',
            startsAt: `${day}T15:00:00.000Z`,
            endsAt: `${day}T16:00:00.000Z`,
            status: 'confirmed',
            totalMinor: '4500000',
            currency: 'COP',
            player: { id: 'player-1', displayName: 'Ana Pérez', email: 'ana@mock.test' },
            space: { id: 'space-1', name: 'Cancha Norte', slug: 'norte' },
          },
        ],
      },
    ],
    totals: {
      bookings: 1,
      revenueMinor: '4500000',
      byStatus: {
        pending_payment: 0,
        confirmed: 1,
        checked_in: 0,
        completed: 0,
        cancelled: 0,
        expired: 0,
        no_show: 0,
      },
    },
  };
}

export const makeCases = () => (['/panel/est-1/calendario']);

export const mockEstablishmentId = 'est-1';

export const mockToday = '2026-12-05';

export const makeCancelledId = () => ({
  id: 'bk-1',
  publicCode: 'R-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
  createdByUserId: 'user-1',
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'cancelled' as const,
  paymentMethod: 'cash' as const,
  totalMinor: '4500000',
  currency: 'COP' as const,
  expiresAt: null,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-05T12:00:00.000Z',
});

export const mockSpaceId = 'space-1';

export const mockSlug = 'norte';

export const mockBookingId = 'bk-2';

export const mockPublicCode = 'R-2';

export const makePlayer = () => ({
  id: 'player-1',
  displayName: 'Ana Pérez',
  email: 'ana@mock.test',
});

export const makeSpace = () => ({ id: 'space-1', name: 'Cancha Norte', slug: 'norte' });

export const makeFillEvent = () => ({ title: 'Clínica de saque', start: '09:00', end: '10:30' });

export const makeFillEvent2 = () => ({ title: 'Clase corta', start: '10:00', end: '09:00' });

export const makeFechaInput = () => ({ target: { value: '' } });

export const makeFinInput = () => ({ target: { value: '11:00' } });

export const makeFillEvent3 = () => ({ title: 'Charla de táctica', start: '18:30', end: '19:30' });

export const mockSetItem = 'globalsport.owner-events.v1';

export const makeEventsAndSeeded = () => ({
  events: [
    {
      id: 'legacy-1',
      establishmentId: 'est-1',
      spaceId: null,
      title: 'Evento v1',
      date: '2026-12-05',
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ],
  seeded: [],
});

export const sampleData = {
  name: 'Cancha Norte',
  status: 'confirmed',
  totalMinor: '9000000',
  currency: 'COP',
} as const;
