import {
  sampleData,
  makeVenuesQueryParamsInput,
  makeVenuesQueryParamsInput2,
  makeVenuesQueryParamsInput3,
  makeVenuesQueryParamsInput4,
  makeVenueListInput,
  makeVenueListInput2,
  makeRatingAverageCases,
  mockSlug,
  makePayloadCases,
  makeVenueListInput3,
  makeVenueDetailInput,
  makeVenueDetailInput2,
  makeVenueDetailInput3,
  makePages,
  mockCity,
  makeHttp200PagePayload,
  makePublicVenuesInput,
  makeHttp200PagePayload2,
  makePublicVenuesInput2,
  makeHttp200Slug,
  mockFetchPublicVenue,
  makePublicVenueInput,
  mockFetchPublicVenue2,
  makePublicVenueInput2,
  makeHttp200Cities,
  makeHttp404Response,
  makeHttp200PagePayload3,
} from './mocks/geo.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildVenuesQueryParams,
  collectCatalogFacets,
  fetchPublicCatalogFilters,
  fetchPublicVenue,
  fetchPublicVenues,
  MAX_FACET_PAGES,
  normalizeVenueDetail,
  normalizeVenueList,
  PUBLIC_CATALOG_FILTERS_PATH,
  PUBLIC_VENUES_MAX_PAGE_SIZE,
  PUBLIC_VENUES_PAGE_SIZE,
} from '../../src/api/geo';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

describe('buildVenuesQueryParams', () => {
  it('usa page/pageSize del contrato por defecto', () => {
    expect(
      buildVenuesQueryParams(makeVenuesQueryParamsInput()),
    ).toEqual({ page: 1, pageSize: PUBLIC_VENUES_PAGE_SIZE });
  });

  it('serializa coordenadas válidas y limita el tamaño de página', () => {
    expect(
      buildVenuesQueryParams(makeVenuesQueryParamsInput2()),
    ).toEqual({
      city: 'Bogotá',
      sport: 'futbol',
      page: 2,
      pageSize: PUBLIC_VENUES_MAX_PAGE_SIZE,
      latitude: 4.65,
      longitude: -74.05,
    });

    expect(buildVenuesQueryParams(makeVenuesQueryParamsInput3())).toEqual({
      page: 1,
      pageSize: PUBLIC_VENUES_PAGE_SIZE,
    });
  });

  it('nunca envía cursor: el contrato público pagina por número', () => {
    const params = buildVenuesQueryParams(makeVenuesQueryParamsInput4());
    expect(params).not.toHaveProperty('cursor');
    expect(params).not.toHaveProperty('limit');
    expect(params).toEqual({ page: 3, pageSize: PUBLIC_VENUES_PAGE_SIZE });
  });
});

describe('normalizeVenueList', () => {
  it('normaliza la página del contrato con la distancia y la foto del servicio', () => {
    const list = normalizeVenueList(makeVenueListInput());

    expect(list).toMatchObject({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
    expect(list.items).toEqual([
      {
        id: 'v1',
        slug: 'sede-1',
        name: 'Sede 1',
        city: 'Bogotá',
        address: null,
        distanceKm: 1.52,
        sports: ['futbol', 'padel'],
        photoUrl: 'https://cdn.example/a.jpg',
        logoUrl: null,
        primaryColor: null,
        secondaryColor: null,
        bannerUrl: null,
        ratingAverage: null,
        ratingCount: 0,
      },
    ]);
  });

  it('publica el promedio de estrellas que envía el servicio', () => {
    const [venue] = normalizeVenueList(makeVenueListInput2()).items;

    expect(venue.ratingAverage).toBe(4.3);
    expect(venue.ratingCount).toBe(7);
  });

  it('descarta un promedio fuera de rango en vez de inventar estrellas', () => {
    for (const ratingAverage of makeRatingAverageCases()) {
      const [venue] = normalizeVenueList({
        items: [
          { slug: mockSlug, name: sampleData.name, ratingAverage, ratingCount: sampleData.ratingCount },
        ],
      }).items;

      expect(venue.ratingAverage).toBeNull();
    }
  });

  it('tolera respuestas vacías o inválidas sin inventar sedes', () => {
    for (const payload of makePayloadCases()) {
      const list = normalizeVenueList(payload);
      expect(list.items).toEqual([]);
      expect(list.totalPages).toBe(0);
    }
  });

  it('no inventa distancia cuando el servicio no la envía', () => {
    const [venue] = normalizeVenueList(makeVenueListInput3()).items;

    expect(venue.distanceKm).toBeNull();
    expect(venue.photoUrl).toBeNull();
  });
});

describe('normalizeVenueDetail', () => {
  it('convierte distanceKm, fotos y horarios del contrato', () => {
    const venue = normalizeVenueDetail(makeVenueDetailInput());

    expect(venue.id).toBe('v1');
    expect(venue.distanceKm).toBe(2.4);
    expect(venue.logoUrl).toBe('https://cdn.example/logo.png');
    expect(venue.spaces[0]).toMatchObject({
      id: 's1',
      photoUrl: 'https://cdn.example/s1.jpg',
      operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 360 }],
    });
  });

  it('descarta horarios incompletos y usa presentationImageUrl si falta photoUrl', () => {
    const venue = normalizeVenueDetail(makeVenueDetailInput2());

    expect(venue.spaces[0].photoUrl).toBe('https://cdn.example/s1.jpg');
    expect(venue.spaces[0].operatingHours).toEqual([]);
  });

  it('publica el promedio y el número de reseñas de la ficha', () => {
    const venue = normalizeVenueDetail(makeVenueDetailInput3());

    expect(venue.ratingAverage).toBe(5);
    expect(venue.ratingCount).toBe(2);
  });
});

describe('collectCatalogFacets', () => {
  it('recorre páginas del contrato, cuenta sedes y traduce el deporte', async () => {
    const pages: Record<number, unknown> = makePages();

    const fetchPage = vi.fn(async ({ page }: { page?: number | null }) =>
      normalizeVenueList(pages[page ?? 1]),
    );

    await expect(collectCatalogFacets(fetchPage)).resolves.toEqual({
      cities: [
        { slug: 'bogota', name: 'Bogotá', count: 2 },
        { slug: 'medellin', name: 'Medellín', count: 1 },
      ],
      sports: [
        { slug: 'futbol', name: 'Fútbol', count: 2 },
        { slug: 'padel', name: 'Pádel', count: 2 },
      ],
    });
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(fetchPage).toHaveBeenNthCalledWith(1, {
      page: 1,
      pageSize: PUBLIC_VENUES_MAX_PAGE_SIZE,
    });
  });

  it('se corta en MAX_FACET_PAGES y nunca recorre el catálogo completo', async () => {
    const fetchPage = vi.fn(async ({ page }: { page?: number | null }) =>
      normalizeVenueList({
        items: [{ slug: `s-${page}`, name: sampleData.name2, city: mockCity, sports: [] }],
        page: page ?? 1,
        pageSize: sampleData.pageSize,
        total: sampleData.total,
        totalPages: sampleData.totalPages,
      }),
    );

    await collectCatalogFacets(fetchPage);
    expect(fetchPage).toHaveBeenCalledTimes(MAX_FACET_PAGES);
  });
});

describe('catálogo público API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => (makeHttp200PagePayload()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('consulta el listado con page/pageSize, filtros y cercanía', async () => {
    await fetchPublicVenues(makePublicVenuesInput());

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/public/establishments');
    expect(request.method).toBe('get');
    expect(request.params).toEqual({
      city: 'Bogotá',
      sport: 'futbol',
      page: 2,
      pageSize: PUBLIC_VENUES_PAGE_SIZE,
      latitude: 4.65,
      longitude: -74.05,
    });
  });

  it('devuelve la página normalizada con su total', async () => {
    transport.setHandler(() => (makeHttp200PagePayload2()));

    await expect(fetchPublicVenues(makePublicVenuesInput2())).resolves.toMatchObject({
      page: 1,
      total: 30,
      totalPages: 3,
      items: [{ slug: 'sede-1', distanceKm: 1.2 }],
    });
  });

  it('consulta la ficha por slug codificado y omite coordenadas inválidas', async () => {
    transport.setHandler(() => (makeHttp200Slug()));
    await fetchPublicVenue(mockFetchPublicVenue, makePublicVenueInput());
    expect(transport.requests.at(-1)!.url).toBe(
      '/public/establishments/sede%20norte%2Fcentro',
    );
    expect(transport.requests.at(-1)!.params).toBeUndefined();

    await fetchPublicVenue(mockFetchPublicVenue2, makePublicVenueInput2());
    expect(transport.requests.at(-1)!.params).toEqual({
      latitude: 4.65,
      longitude: -74.05,
    });
  });

  it('usa el endpoint de filtros cuando existe', async () => {
    transport.setHandler((config) => {
      expect(config.url).toBe(PUBLIC_CATALOG_FILTERS_PATH);
      return makeHttp200Cities();
    });

    await expect(fetchPublicCatalogFilters()).resolves.toEqual({
      cities: [{ slug: 'bogota', name: 'Bogotá' }],
      sports: [],
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('deriva las facetas del catálogo si el endpoint responde 404', async () => {
    transport.setHandler((config) => {
      if (config.url === PUBLIC_CATALOG_FILTERS_PATH) {
        return makeHttp404Response();
      }
      return makeHttp200PagePayload3();
    });

    await expect(fetchPublicCatalogFilters()).resolves.toEqual({
      cities: [{ slug: 'bogota', name: 'Bogotá', count: 1 }],
      sports: [{ slug: 'futbol', name: 'Fútbol', count: 1 }],
    });
    expect(transport.requests.map((request) => request.url)).toEqual([
      PUBLIC_CATALOG_FILTERS_PATH,
      '/public/establishments',
    ]);
  });
});
