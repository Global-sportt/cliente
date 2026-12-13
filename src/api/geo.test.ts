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
  PUBLIC_VENUES_MAX_CURSOR_SIZE,
  PUBLIC_VENUES_MAX_PAGE_SIZE,
  PUBLIC_VENUES_PAGE_SIZE,
  resetCatalogPagination,
} from './geo';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

function pagePayload(items: unknown[] = [], total = items.length) {
  return {
    items,
    page: 1,
    pageSize: 12,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / 12),
  };
}

beforeEach(() => {
  resetCatalogPagination();
});

describe('buildVenuesQueryParams', () => {
  it('usa page/pageSize del contrato por defecto', () => {
    expect(
      buildVenuesQueryParams({ city: '  ', sport: null, page: 0, pageSize: 0 }),
    ).toEqual({ page: 1, pageSize: PUBLIC_VENUES_PAGE_SIZE });
  });

  it('serializa coordenadas válidas y limita el tamaño de página', () => {
    expect(
      buildVenuesQueryParams({
        city: 'Bogotá',
        sport: 'futbol',
        page: 2.9,
        pageSize: 200,
        latitude: 4.65,
        longitude: -74.05,
      }),
    ).toEqual({
      city: 'Bogotá',
      sport: 'futbol',
      page: 2,
      pageSize: PUBLIC_VENUES_MAX_PAGE_SIZE,
      latitude: 4.65,
      longitude: -74.05,
    });

    expect(buildVenuesQueryParams({ latitude: 120, longitude: 300 })).toEqual({
      page: 1,
      pageSize: PUBLIC_VENUES_PAGE_SIZE,
    });
  });

  it('en modo cursor envía limit/cursor y no page', () => {
    expect(
      buildVenuesQueryParams(
        { city: 'Bogotá', pageSize: 200, cursor: 'abc==' },
        'cursor',
      ),
    ).toEqual({
      city: 'Bogotá',
      limit: PUBLIC_VENUES_MAX_CURSOR_SIZE,
      cursor: 'abc==',
    });
    expect(buildVenuesQueryParams({}, 'cursor')).toEqual({
      limit: PUBLIC_VENUES_PAGE_SIZE,
    });
  });
});

describe('normalizeVenueList', () => {
  it('normaliza la página clásica y sintetiza el cursor de la siguiente', () => {
    const list = normalizeVenueList({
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

    expect(list.nextCursor).toBe('2');
    expect(list.total).toBe(2);
    expect(list.totalPages).toBe(2);
    expect(list.items).toEqual([
      {
        slug: 'sede-1',
        name: 'Sede 1',
        city: 'Bogotá',
        address: null,
        latitude: null,
        longitude: null,
        distanceMeters: 1520,
        sports: ['futbol', 'padel'],
        photos: ['https://cdn.example/a.jpg'],
        spacesCount: 0,
        logoUrl: null,
        primaryColor: null,
        secondaryColor: null,
        bannerUrl: null,
      },
    ]);
  });

  it('acepta la respuesta por cursor y no sintetiza página siguiente', () => {
    expect(
      normalizeVenueList({
        data: [{ slug: 'sede-1', name: 'Sede 1', distanceMeters: 350 }],
        nextCursor: 'next==',
      }),
    ).toMatchObject({
      nextCursor: 'next==',
      total: null,
      totalPages: null,
      items: [{ slug: 'sede-1', distanceMeters: 350 }],
    });
  });

  it('tolera respuestas vacías o inválidas', () => {
    for (const payload of [null, {}, { data: [] }]) {
      const list = normalizeVenueList(payload);
      expect(list.items).toEqual([]);
      expect(list.nextCursor).toBeNull();
    }
  });

  it('no inventa distancia cuando el servicio no la envía', () => {
    const [venue] = normalizeVenueList({
      data: [{ slug: 'sede-1', name: 'Sede 1' }],
    }).items;

    expect(venue.distanceMeters).toBeNull();
    expect(venue.latitude).toBeNull();
  });
});

describe('normalizeVenueDetail', () => {
  it('convierte distanceKm, fotos y horarios del contrato', () => {
    const venue = normalizeVenueDetail({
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
          sport: 'futbol',
          photoUrl: 'https://cdn.example/s1.jpg',
          operatingHours: [
            { dayOfWeek: 1, opensAtMinutes: 360, closesAtMinutes: 720 },
          ],
        },
      ],
    });

    expect(venue.distanceMeters).toBe(2400);
    expect(venue.logoUrl).toBe('https://cdn.example/logo.png');
    expect(venue.spaces[0]).toMatchObject({
      id: 's1',
      photoUrl: 'https://cdn.example/s1.jpg',
      operatingHours: [{ dayOfWeek: 1 }],
    });
  });
});

describe('collectCatalogFacets', () => {
  it('recorre el cursor, cuenta sedes y traduce el deporte', async () => {
    const pages: Record<string, unknown> = {
      '': {
        data: [
          { slug: 'a', name: 'A', city: 'Bogotá', sports: ['futbol'] },
          { slug: 'b', name: 'B', city: 'Bogotá', sports: ['futbol', 'padel'] },
        ],
        nextCursor: 'p2',
      },
      p2: {
        data: [{ slug: 'c', name: 'C', city: 'Medellín', sports: ['padel'] }],
        nextCursor: null,
      },
    };

    const fetchPage = vi.fn(async ({ cursor }: { cursor?: string | null }) =>
      normalizeVenueList(pages[cursor ?? '']),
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
      pageSize: PUBLIC_VENUES_MAX_CURSOR_SIZE,
      cursor: null,
    });
  });

  it('corta una cadena de cursores repetidos', async () => {
    const fetchPage = vi.fn(async () =>
      normalizeVenueList({
        data: [{ slug: 'a', name: 'A', city: 'Cali', sports: [] }],
        nextCursor: 'loop',
      }),
    );

    await collectCatalogFacets(fetchPage);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(fetchPage.mock.calls.length).toBeLessThan(MAX_FACET_PAGES);
  });
});

describe('catálogo público API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => ({ status: 200, data: pagePayload() }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
    resetCatalogPagination();
  });

  it('consulta el listado con page/pageSize, filtros y cercanía', async () => {
    await fetchPublicVenues({
      city: 'Bogotá',
      sport: 'futbol',
      page: 2,
      latitude: 4.65,
      longitude: -74.05,
    });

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

  it('si el API rechaza page/pageSize, negocia cursor y lo reutiliza', async () => {
    transport.setHandler((config) => {
      if (config.params?.page !== undefined) {
        return {
          status: 400,
          data: { code: 'VALIDATION_ERROR', message: 'Parámetros inválidos.' },
        };
      }
      return {
        status: 200,
        data: { data: [{ slug: 'sede-1', name: 'Sede 1' }], nextCursor: 'n2' },
      };
    });

    await expect(fetchPublicVenues({ city: 'Bogotá' })).resolves.toMatchObject({
      nextCursor: 'n2',
      items: [{ slug: 'sede-1' }],
    });
    expect(transport.requests).toHaveLength(2);
    expect(transport.requests[1].params).toEqual({
      city: 'Bogotá',
      limit: PUBLIC_VENUES_PAGE_SIZE,
    });

    transport.requests.length = 0;
    await fetchPublicVenues({ city: 'Bogotá', cursor: 'n2' });
    expect(transport.requests).toHaveLength(1);
    expect(transport.requests[0].params).toEqual({
      city: 'Bogotá',
      limit: PUBLIC_VENUES_PAGE_SIZE,
      cursor: 'n2',
    });
  });

  it('en modo paginado interpreta el cursor sintetizado como página', async () => {
    transport.setHandler((config) => ({
      status: 200,
      data: { ...pagePayload([], 30), page: config.params?.page ?? 1 },
    }));

    await fetchPublicVenues({ page: 1 });
    const next = await fetchPublicVenues({ cursor: '2' });

    expect(transport.requests.at(-1)!.params).toMatchObject({ page: 2 });
    expect(next.page).toBe(2);
  });

  it('consulta la ficha por slug codificado y omite coordenadas inválidas', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { slug: 'sede-norte', name: 'Sede Norte' },
    }));
    await fetchPublicVenue('sede norte/centro', {
      latitude: null,
      longitude: -74.05,
    });
    expect(transport.requests.at(-1)!.url).toBe(
      '/public/establishments/sede%20norte%2Fcentro',
    );
    expect(transport.requests.at(-1)!.params).toBeUndefined();

    await fetchPublicVenue('sede-norte', {
      latitude: 4.65,
      longitude: -74.05,
    });
    expect(transport.requests.at(-1)!.params).toEqual({
      latitude: 4.65,
      longitude: -74.05,
    });
  });

  it('usa el endpoint de filtros cuando existe', async () => {
    transport.setHandler((config) => {
      expect(config.url).toBe(PUBLIC_CATALOG_FILTERS_PATH);
      return {
        status: 200,
        data: { cities: [{ slug: 'bogota', name: 'Bogotá' }] },
      };
    });

    await expect(fetchPublicCatalogFilters()).resolves.toEqual({
      cities: [{ slug: 'bogota', name: 'Bogotá' }],
      sports: [],
    });
  });

  it('deriva las facetas del catálogo si el endpoint responde 404', async () => {
    transport.setHandler((config) => {
      if (config.url === PUBLIC_CATALOG_FILTERS_PATH) {
        return { status: 404, data: {} };
      }
      return {
        status: 200,
        data: pagePayload([
          { slug: 'sede-1', name: 'Sede 1', city: 'Bogotá', sports: ['futbol'] },
        ]),
      };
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
