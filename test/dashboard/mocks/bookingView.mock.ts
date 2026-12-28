import type { Booking } from '../../../src/api/venue';
import type { CourtItem } from '../../../src/dashboard/model';

export const booking: Booking = {
  id: 'b1',
  publicCode: 'GS-001',
  establishmentId: 'e1',
  spaceId: 'court-1',
  playerId: 'p1',
  createdByUserId: 'u-staff',
  startsAt: '2026-03-01T15:00:00.000Z',
  endsAt: '2026-03-01T16:00:00.000Z',
  status: 'confirmed',
  paymentMethod: 'card',
  totalMinor: '5000000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '',
  updatedAt: '',
};

export const courts: CourtItem[] = [
  {
    id: 'court-1',
    establishmentId: 'e1',
    name: 'Cancha 1',
    status: 'active',
    image: '',
    href: '/panel/e1/espacios',
    sport: 'tenis',
  },
];

export const mockEmail = 'a@b.co';

export const makeCancelledMonthSummary = () => ([
  booking,
  { ...booking, id: 'b2', startsAt: '2026-02-28T12:00:00.000Z', status: 'cancelled' as const },
]);

export const mockMonthSummary = '2026-03-01';

export const makeCancelledMonthSummary2 = () => ([
  booking,
  {
    ...booking,
    id: 'b-cancelled',
    startsAt: '2026-03-10T15:00:00.000Z',
    status: 'cancelled' as const,
  },
]);

export const mockMonthSummary2 = '2026-03-15';

export const makeMonthSummary = () => ([
  booking,
  // Cobrada en otra moneda: cuenta como reserva, no como ingreso en COP.
  { ...booking, id: 'b-usd', totalMinor: '900000', currency: 'USD' as const },
]);

export const makeMonthSummary2 = () => ([
  {
    ...booking,
    id: 'b-feb',
    startsAt: '2026-03-01T02:00:00.000Z',
    endsAt: '2026-03-01T03:00:00.000Z',
  },
]);

export const sampleData = {
  ana: ' Ana ',
  x: 'X',
  emptyText: '',
  jugador: 'Jugador',
  americaBogota: 'America/Bogota',
  currencyCOP: 'COP',
} as const;
