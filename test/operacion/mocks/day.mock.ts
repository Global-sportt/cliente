import type { Agenda } from '../../../src/api/venue';

export const TZ = 'America/Bogota';

export function agenda(): Agenda {
  return {
    date: '2026-12-05',
    timezone: TZ,
    currency: 'COP',
    spaces: [
      {
        id: 'space-2',
        name: 'Cancha 2',
        slug: 'cancha-2',
        bookings: [
          {
            id: 'b-2',
            publicCode: 'R-2',
            startsAt: '2026-12-05T18:00:00.000Z',
            endsAt: '2026-12-05T19:00:00.000Z',
            status: 'confirmed',
            totalMinor: '5000000',
            currency: 'COP',
            player: { id: 'p-1', displayName: null, email: 'jugador@test.co' },
            space: { id: 'space-2', name: 'Cancha 2', slug: 'cancha-2' },
          },
        ],
      },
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
            status: 'cancelled',
            totalMinor: '9000000',
            currency: 'COP',
            player: { id: 'p-2', displayName: 'Leo', email: 'leo@test.co' },
            space: { id: 'space-1', name: 'Cancha 1', slug: 'cancha-1' },
          },
        ],
      },
    ],
    totals: {
      bookings: 2,
      revenueMinor: '5000000',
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

export const mockClockMinutes = '2026-12-05T15:00:00.000Z';

export const makeFilterShiftsByInterval = () => ({ from: '10:00', to: '11:00' });

export const makeFilterShiftsByInterval2 = () => ({ from: '12:00' });

export const makeFilterShiftsByInterval3 = () => ({ from: '13:00', to: '10:00' });

export const sampleData = {
  totalMinor: 'no-es-numero',
  time: '10:00',
  time2: '24:00',
  time3: '9:00',
} as const;
