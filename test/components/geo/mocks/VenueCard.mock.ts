import type { PublicVenueSummary } from '../../../../src/api/geo';

export function venue(overrides: Partial<PublicVenueSummary> = {}): PublicVenueSummary {
  return {
    id: 'est-1',
    slug: 'sede-norte',
    name: 'Sede Norte',
    city: 'Bogotá',
    address: 'Calle 100',
    distanceKm: null,
    sports: ['futbol', 'padel'],
    photoUrl: null,
    logoUrl: null,
    primaryColor: null,
    secondaryColor: null,
    bannerUrl: null,
    ratingAverage: null,
    ratingCount: 0,
    ...overrides,
  };
}

export const makeVenue = () => ({
  photoUrl: 'https://cdn.example/cancha.jpg',
  logoUrl: 'https://cdn.example/logo.png',
  distanceKm: 0.35,
});

export const makeVenue2 = () => ({ bannerUrl: 'https://cdn.example/banner.jpg' });

export const makeVenue3 = () => ({ city: null, address: null });

export const makeVenue4 = () => ({ photoUrl: 'javascript:alert(1)' });

export const makeVenue5 = () => ({ photoUrl: 'https://cdn.example/rota.jpg' });
