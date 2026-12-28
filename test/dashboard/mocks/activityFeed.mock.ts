import type { Booking } from '../../../src/api/venue';
import { type ActivityVenue } from '../../../src/dashboard/activityFeed';

export function booking(patch: Partial<Booking> = {}): Booking {
  return {
    id: 'b1',
    publicCode: 'GS-001',
    establishmentId: 'e1',
    spaceId: 's1',
    playerId: 'p1',
    createdByUserId: 'u1',
    startsAt: '2026-12-10T15:00:00.000Z',
    endsAt: '2026-12-10T16:00:00.000Z',
    status: 'confirmed',
    paymentMethod: 'card',
    totalMinor: '150000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...patch,
  };
}

export function venue(patch: Partial<ActivityVenue> = {}): ActivityVenue {
  return {
    id: 'e1',
    name: 'Sede Norte',
    spaces: [
      { id: 's1', name: 'Cancha 1' },
      { id: 's2', name: 'Cancha 2' },
    ],
    bookings: [],
    ...patch,
  };
}

export const makeActivityFeedInput = () => ([
  venue({
    bookings: [
      booking({ id: 'old', createdAt: '2026-12-01T08:00:00.000Z' }),
      booking({
        id: 'new',
        createdAt: '2026-12-03T08:00:00.000Z',
        spaceId: 's2',
      }),
      booking({ id: 'mid', createdAt: '2026-12-02T08:00:00.000Z' }),
    ],
  }),
]);

export const makeCancelledBuildActivityFeed = () => ([
  venue({
    bookings: [
      booking({
        id: 'cancel',
        status: 'cancelled' as const,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-04T09:00:00.000Z',
      }),
    ],
  }),
]);

export const makeActivityFeedInput2 = () => ([
  venue({ id: 'e1', name: 'Sede Norte', bookings: [booking({ id: 'a' })] }),
  venue({
    id: 'e2',
    name: 'Sede Sur',
    bookings: [booking({ id: 'b', createdAt: '2026-12-02T10:00:00.000Z' })],
  }),
]);

export const makeActivityFeedInput3 = () => ([
  venue({
    spaces: [],
    bookings: [booking({ id: 'x', spaceId: 'desconocida' })],
  }),
]);

export const mockDate = '2026-12-05T12:00:00.000Z';

export const mockFormatRelativeTime = '2026-12-05T11:59:40.000Z';

export const mockFormatRelativeTime2 = '2026-12-05T11:45:00.000Z';

export const mockFormatRelativeTime3 = '2026-12-05T10:00:00.000Z';

export const mockFormatRelativeTime4 = '2026-12-04T12:00:00.000Z';

export const mockFormatRelativeTime5 = '2026-12-02T12:00:00.000Z';

export const mockFormatRelativeTime6 = '2026-10-01T12:00:00.000Z';

export const mockFormatRelativeTime7 = '2026-12-06T12:00:00.000Z';

export const sampleData = {
  buildActivityFeedValue: 2,
  noEsFecha: 'no-es-fecha',
} as const;
