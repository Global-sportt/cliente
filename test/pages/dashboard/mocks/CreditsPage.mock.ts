import type { Booking, EstablishmentCustomer } from '../../../../src/api/venue';

const pendingCard: Booking = {
  id: 'bk-1',
  publicCode: 'R-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
  createdByUserId: 'user-1',
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'pending_payment',
  paymentMethod: 'card',
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
};

export const confirmedCash: Booking = {
  ...pendingCard,
  id: 'bk-2',
  publicCode: 'R-2',
  status: 'confirmed',
  paymentMethod: 'cash',
};

const customers: EstablishmentCustomer[] = [
  {
    id: 'player-1',
    displayName: 'Ana Pérez',
    email: 'ana@mock.test',
    bookingsCount: 1,
    lastBookingAt: '2026-12-05T12:00:00.000Z',
  },
];

export const readyQuery = <T,>(data: T) => ({
  data,
  isPending: false,
  isError: false,
  isSuccess: true,
  error: null,
});

export function baseData(overrides: Record<string, unknown> = {}) {
  return {
    establishmentId: 'est-1',
    today: '2026-12-05',
    timeZone: 'America/Bogota',
    currency: 'COP',
    venues: [{ id: 'est-1', name: 'Sede Norte' }],
    venue: { id: 'est-1', name: 'Sede Norte' },
    courts: [
      {
        id: 'space-1',
        establishmentId: 'est-1',
        name: 'Cancha Norte',
        status: 'active',
        image: 'cancha.jpg',
        sport: 'padel',
      },
    ],
    courtsStatus: 'ready',
    bookings: readyQuery([pendingCard, confirmedCash]),
    customers: readyQuery(customers),
    memberships: readyQuery([]),
    detail: readyQuery({
      id: 'est-1',
      name: 'Sede Norte',
      paymentReminderMessageTemplate: 'Hola {{codigo}}, te esperamos en {{cancha}}.',
    }),
    ...overrides,
  };
}

export const makeCases = () => (['/panel/est-1/creditos']);

export const makeSendBookingPaymentLinkEmailResponse = () => ({
  bookingId: 'bk-1',
  publicCode: 'R-1',
  sentAt: '2026-12-05T12:00:00.000Z',
  nextAllowedAt: '2026-12-05T16:00:00.000Z',
  sentToEmail: 'ana@mock.test',
});

export const makeSendBookingPaymentReminderResponse = () => ({
  bookingId: 'bk-1',
  publicCode: 'R-1',
  sentAt: '2026-12-05T12:00:00.000Z',
  nextAllowedAt: '2026-12-05T16:00:00.000Z',
});

export const makeEstablishmentResponse = () => ({
  paymentReminderMessageTemplate: 'Nueva plantilla',
});
