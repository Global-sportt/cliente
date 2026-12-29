import type { Booking } from '../../../src/api/bookings';
import type { PublicUser } from '../../../src/api/types';

export const player: PublicUser = {
  id: 'player-1',
  email: 'jugadora@example.test',
  status: 'active',
  emailVerified: true,
  displayName: 'Jugadora Uno',
  firstName: 'Jugadora',
  lastName: 'Uno',
  nationalId: null,
  residenceAddress: null,
  residenceCity: null,
  birthDate: null,
  sex: null,
  avatarUrl: null,
  locale: 'es-CO',
  createdAt: '2026-11-01T00:00:00.000Z',
};

export const OWN = {
  pendingCard: '11111111-1111-4111-8111-111111111111',
  pendingCardOtherVenue: '22222222-2222-4222-8222-222222222222',
  pendingCash: '33333333-3333-4333-8333-333333333333',
  paidCard: '44444444-4444-4444-8444-444444444444',
  failedCard: '55555555-5555-4555-8555-555555555555',
  foreign: '66666666-6666-4666-8666-666666666666',
} as const;

export function booking(id: string, overrides: Partial<Booking> = {}): Booking {
  return {
    id,
    publicCode: 'PROPIA-123',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: player.id,
    createdByUserId: player.id,
    startsAt: '2026-12-20T15:00:00.000Z',
    endsAt: '2026-12-20T16:00:00.000Z',
    status: 'pending_payment',
    paymentMethod: 'card',
    totalMinor: '4500000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-13T12:00:00.000Z',
    updatedAt: '2026-12-13T12:00:00.000Z',
    ...overrides,
  };
}

export const ownBookings = (): Booking[] => [
  booking(OWN.pendingCard),
  booking(OWN.pendingCardOtherVenue, { establishmentId: 'est-2' }),
  booking(OWN.pendingCash, { paymentMethod: 'cash' }),
  booking(OWN.paidCard, { status: 'confirmed', publicCode: 'PROPIA-PAGADA' }),
  booking(OWN.failedCard, { status: 'expired', publicCode: 'PROPIA-FALLIDA' }),
];

const venue = {
  id: 'est-1',
  slug: 'sede-norte',
  name: 'Sede Norte',
  city: 'Bogotá',
  address: 'Calle 100 # 15-20',
  contactPhone: '+57 300 123 4567',
  contactEmail: 'hola@sede.test',
  timezone: 'America/Bogota',
  currency: 'COP',
  latitude: 4.65,
  longitude: -74.05,
  distanceKm: null,
  sports: ['futbol'],
  photos: [],
  spaces: [],
};

export const makeBooking = () => ({
  playerId: 'player-2',
  createdByUserId: 'player-2',
  publicCode: 'AJENA-999',
  totalMinor: '9999999',
});

export const makeNotFoundError = () => ({
  status: 404,
  data: { status: 404, code: 'NOT_FOUND' as const, message: 'No encontrado' },
});

export const mockCode = 'UNAUTHORIZED';

export const makeHttp200Venue = () => ({ status: 200, data: venue });

export const makeActiveStatus = () => ({
  status: 200,
  data: {
    id: 'est-1',
    name: 'Sede Norte',
    slug: 'sede-norte',
    timezone: 'America/Bogota',
    currency: 'COP' as const,
    status: 'active' as const,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
});

export const makeBookings = () => ([booking(OWN.pendingCash, { paymentMethod: 'cash' as const })]);

export const makeBookings2 = () => ([booking(OWN.pendingCardOtherVenue, { establishmentId: 'est-2' })]);

export const sampleData = {
  message: 'Sin sesión',
  meBookingsRoute: '/me/bookings',
  sedesSedeNorteRoute: '/sedes/sede-norte',
  pagarReservaNoEsUuidRoute: '/pagar/reserva/no-es-uuid?status=paid',
  authCallbackRoute: '/auth/callback?oauth=success&from=%2F%2Fevil.example%2Fpagar',
} as const;
