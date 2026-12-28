import type { Booking } from '../../../src/api/bookings';

export function venueDetail(overrides: Record<string, unknown> = {}) {
  return {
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
    sports: ['futbol', 'padel'],
    photos: ['https://cdn.example/cancha.jpg'],
    spaces: [
      {
        id: 'space-1',
        name: 'Cancha principal',
        sport: 'futbol',
        operatingHours: [
          { dayOfWeek: 1, opensAtMinutes: 360, closesAtMinutes: 720 },
        ],
      },
    ],
    ...overrides,
  };
}

export function pendingBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'booking-uuid',
    publicCode: 'PRIVADO-123',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'player-1',
    createdByUserId: 'player-1',
    startsAt: '2026-12-20T15:00:00.000Z',
    endsAt: '2026-12-20T16:00:00.000Z',
    status: 'pending_payment',
    paymentMethod: 'card',
    totalMinor: '120000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-13T12:00:00.000Z',
    updatedAt: '2026-12-13T12:00:00.000Z',
    ...overrides,
  };
}

export const makeVenueRoute = () => (['/sedes/sede-norte']);

export const makeEmptyReviewList = () => ({
  items: [],
  nextCursor: null,
  hasMore: false,
  ratingAverage: null,
  ratingCount: 0,
});

export const makeIneligibleReviewer = () => ({
  review: null,
  canReview: false,
  ratingAverage: null,
  ratingCount: 0,
});

export const mockAppStoreUrl = 'https://apps.apple.com/app/id1';

export const makeAuthenticatedState = () => ({ status: 'authenticated' as const });

export const makeEstablishmentNotFoundError = () => ({
  status: 404,
  code: 'ESTABLISHMENT_NOT_FOUND' as const,
  message: 'El establecimiento no existe o no está disponible.',
});

export const makeMissingVenueFields = () => ({
  city: null,
  address: null,
  contactPhone: null,
  contactEmail: null,
  latitude: null,
  longitude: null,
  sports: [],
  photos: [],
  spaces: [],
});

export const makeRatingSummary = () => ({ ratingAverage: 4.3, ratingCount: 2 });

export const makePublicReviews = () => ({
  items: [
    {
      id: 'rev-1',
      rating: 5,
      comment: 'Canchas impecables',
      authorName: 'Ana R.',
      createdAt: '2026-12-20T14:00:00.000Z',
      updatedAt: '2026-12-20T14:00:00.000Z',
    },
  ],
  nextCursor: null,
  hasMore: false,
  ratingAverage: 4.3,
  ratingCount: 2,
});

export const makeNewReviewer = () => ({review:null,canReview:true});

export const makePublishedReview = () => ({review:{rating:5,comment:null},canReview:true});

export const makeEligibleReviewer = () => ({
  review: null,
  canReview: true,
  ratingAverage: null,
  ratingCount: 0,
});
