import type { PublicVenueSummary } from '../../../../src/api/geo';

export function venue(overrides: Partial<PublicVenueSummary> = {}): PublicVenueSummary {
  return {
    id: 'est-1',
    slug: 'sede-norte',
    name: 'Sede Norte',
    city: 'Bogotá',
    address: 'Calle 100',
    distanceKm: null,
    sports: ['futbol'],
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

export function page(
  items: PublicVenueSummary[],
  overrides: Record<string, number> = {},
) {
  return {
    items,
    page: 1,
    pageSize: 12,
    total: items.length,
    totalPages: 1,
    ...overrides,
  };
}

export const makePublicCatalogFiltersResponse = () => ({
  cities: [{ slug: 'bogota', name: 'Bogotá', count: 2 }],
  sports: [{ slug: 'futbol', name: 'Fútbol', count: 2 }],
});

export const makePage = () => ([venue({ distanceKm: 0.35 })]);

export const makePage2 = () => ({ total: 2, totalPages: 2 });

export const makePage3 = () => ([venue({ slug: 'sede-sur', name: 'Sede Sur', distanceKm: 1.52 })]);

export const makePage4 = () => ({
  page: 2,
  total: 2,
  totalPages: 2,
});

export const makePage5 = () => ({ total: 1 });

export const makeCatalogInput = () => ({
  mode: 'city' as const,
  fixedCity: 'bogota',
  canonicalPath: '/sedes/ciudad/bogota',
});

export const makeCiudadInput = () => ({
  target: { value: 'bogota' },
});

export const makeDeporteInput = () => ({
  target: { value: 'futbol' },
});

export const makeRequestGeolocationResponse = () => ({
  latitude: 4.65,
  longitude: -74.05,
});

export const makeCatalogInput2 = () => ({
  mode: 'sport' as const,
  fixedSport: 'padel',
  canonicalPath: '/sedes/deporte/padel',
});

export const makePublicCatalogFiltersResponse2 = () => ({ cities: [], sports: [] });
