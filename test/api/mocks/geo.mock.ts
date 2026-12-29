function pagePayload(items: unknown[] = [], total = items.length) {
  return {
    items,
    page: 1,
    pageSize: 12,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / 12),
  };
}

export const makeVenuesQueryParamsInput = () => ({ city: '  ', sport: null, page: 0, pageSize: 0 });

export const makeVenuesQueryParamsInput2 = () => ({
  city: 'Bogotá',
  sport: 'futbol' as const,
  page: 2.9,
  pageSize: 200,
  latitude: 4.65,
  longitude: -74.05,
});

export const makeVenuesQueryParamsInput3 = () => ({ latitude: 120, longitude: 300 });

export const makeVenuesQueryParamsInput4 = () => ({ page: 3 });

export const makeVenueListInput = () => ({
  items: [
    {
      id: 'v1',
      slug: 'sede-1',
      name: 'Sede 1',
      city: 'Bogotá',
      address: null,
      sports: ['futbol', 'futbol', 'padel'],
      distanceKm: 1.52,
      photoUrl: 'https://cdn.example/a.jpg',
      logoUrl: null,
      primaryColor: null,
      secondaryColor: null,
      bannerUrl: null,
    },
    { slug: '', name: 'Sin slug' },
  ],
  page: 1,
  pageSize: 1,
  total: 2,
  totalPages: 2,
});

export const makeVenueListInput2 = () => ({
  items: [
    { slug: 'sede-1', name: 'Sede 1', ratingAverage: 4.26, ratingCount: 7 },
  ],
});

export const makeRatingAverageCases = () => ([0, 7, 'alta', null]);

export const mockSlug = 'sede-1';

export const makePayloadCases = () => ([null, {}, { items: 'no' }]);

export const makeVenueListInput3 = () => ({
  items: [{ slug: 'sede-1', name: 'Sede 1' }],
});

export const makeVenueDetailInput = () => ({
  id: 'v1',
  slug: 'sede-1',
  name: 'Sede 1',
  description: 'Canchas',
  city: 'Bogotá',
  latitude: 4.65,
  longitude: -74.05,
  distanceKm: 2.4,
  sports: ['futbol'],
  photos: ['https://cdn.example/a.jpg'],
  logoUrl: 'https://cdn.example/logo.png',
  spaces: [
    {
      id: 's1',
      name: 'Cancha 1',
      sport: 'futbol' as const,
      photoUrl: 'https://cdn.example/s1.jpg',
      operatingHours: [
        { dayOfWeek: 1, opensAtMinutes: 360, closesAtMinutes: 720 },
      ],
    },
  ],
});

export const makeVenueDetailInput2 = () => ({
  slug: 'sede-1',
  name: 'Sede 1',
  spaces: [
    {
      id: 's1',
      name: 'Cancha 1',
      presentationImageUrl: 'https://cdn.example/s1.jpg',
      operatingHours: [{ dayOfWeek: 1 }],
    },
  ],
});

export const makeVenueDetailInput3 = () => ({
  slug: 'sede-1',
  name: 'Sede 1',
  ratingAverage: 5,
  ratingCount: 2,
});

export const makePages = () => ({
  1: {
    items: [
      { slug: 'a', name: 'A', city: 'Bogotá', sports: ['futbol'] },
      { slug: 'b', name: 'B', city: 'Bogotá', sports: ['futbol', 'padel'] },
    ],
    page: 1,
    pageSize: 48,
    total: 3,
    totalPages: 2,
  },
  2: {
    items: [{ slug: 'c', name: 'C', city: 'Medellín', sports: ['padel'] }],
    page: 2,
    pageSize: 48,
    total: 3,
    totalPages: 2,
  },
});

export const mockCity = 'Cali';

export const makeHttp200PagePayload = () => ({ status: 200, data: pagePayload() });

export const makePublicVenuesInput = () => ({
  city: 'Bogotá',
  sport: 'futbol' as const,
  page: 2,
  latitude: 4.65,
  longitude: -74.05,
});

export const makeHttp200PagePayload2 = () => ({
  status: 200,
  data: pagePayload([{ slug: 'sede-1', name: 'Sede 1', distanceKm: 1.2 }], 30),
});

export const makePublicVenuesInput2 = () => ({ page: 1 });

export const makeHttp200Slug = () => ({
  status: 200,
  data: { slug: 'sede-norte', name: 'Sede Norte' },
});

export const mockFetchPublicVenue = 'sede norte/centro';

export const makePublicVenueInput = () => ({
  latitude: null,
  longitude: -74.05,
});

export const mockFetchPublicVenue2 = 'sede-norte';

export const makePublicVenueInput2 = () => ({
  latitude: 4.65,
  longitude: -74.05,
});

export const makeHttp200Cities = () => ({
  status: 200,
  data: { cities: [{ slug: 'bogota', name: 'Bogotá' }] },
});

export const makeHttp404Response = () => ({ status: 404, data: {} });

export const makeHttp200PagePayload3 = () => ({
  status: 200,
  data: pagePayload([
    { slug: 'sede-1', name: 'Sede 1', city: 'Bogotá', sports: ['futbol'] },
  ]),
});

export const sampleData = {
  name: 'Sede 1',
  ratingCount: 3,
  name2: 'S',
  pageSize: 48,
  total: 480,
  totalPages: 10,
} as const;
