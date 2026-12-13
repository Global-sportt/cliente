import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildVenuesQueryParams,
  collectCatalogFacets,
  fetchPublicCatalogFilters,
  fetchPublicVenue,
  fetchPublicVenues,
  MAX_FACET_PAGES,
  normalizeVenueList,
  PUBLIC_CATALOG_FILTERS_PATH,
  PUBLIC_VENUES_MAX_PAGE_SIZE,
  PUBLIC_VENUES_PAGE_SIZE,
} from './geo';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

describe('buildVenuesQueryParams', () => {
  it('omite filtros vacíos y usa el tamaño de página por defecto', () => {
    expect(
      buildVenuesQueryParams({ city: '  ', sport: null, limit: 0 }),
    ).toEqual({ limit: PUBLIC_VENUES_PAGE_SIZE });
  });

  it('incluye cursor y coordenadas válidas, y limita el tamaño de página', () => {
    expect(
      buildVenuesQueryParams({
        city: 'Bogotá',
        sport: 'futbol',
        limit: 200,
        cursor: 'abc==',
        latitude: 4.65,
        longitude: -74.05,
      }),
    ).toEqual({
      city: 'Bogotá',
      sport: 'futbol',
      limit: PUBLIC_VENUES_MAX_PAGE_SIZE,
      cursor: 'abc==',
      latitude: 4.65,
      longitude: -74.05,
    });

    expect(
      buildVenuesQueryParams({ latitude: 120, longitude: 300 }),
    ).toEqual({ limit: PUBLIC_VENUES_PAGE_SIZE });
  });
});

describe('normalizeVenueList', () => {
  it('normaliza la respuesta por cursor y descarta items inválidos', () => {
    expect(
      normalizeVenueList({
        data: [
          {
            slug: 'sede-1',
            name: 'Sede 1',
            city: 'Bogotá',
            address: null,
            latitude: 4.65,
            longitude: -74.05,
            distanceMeters: 1520,
            sports: ['futbol', 'futbol', 'padel'],
            photos: ['https://cdn.example/a.jpg', 'https://cdn.example/a.jpg'],
            spacesCount: 2,
          },
          { slug: '', name: 'Sin slug' },
          null,
        ],
        nextCursor: 'next==',
      }),
    ).toEqual({
      items: [
        {
          slug: 'sede-1',
          name: 'Sede 1',
          city: 'Bogotá',
          address: null,
          latitude: 4.65,
          longitude: -74.05,
          distanceMeters: 1520,
          sports: ['futbol', 'padel'],
          photos: ['https://cdn.example/a.jpg'],
          spacesCount: 2,
          logoUrl: null,
          primaryColor: null,
          secondaryColor: null,
          bannerUrl: null,
        },
      ],
      nextCursor: 'next==',
      total: null,
    });
  });

  it('tolera la página clásica y respuestas vacías', () => {
    expect(normalizeVenueList({ items: [], total: 0 })).toEqual({
      items: [],
      nextCursor: null,
      total: 0,
    });
    expect(normalizeVenueList(null)).toEqual({
      items: [],
      nextCursor: null,
      total: 0,
    });
  });

  it('no inventa distancia cuando el servicio no la envía', () => {
    const [venue] = normalizeVenueList({
      data: [{ slug: 'sede-1', name: 'Sede 1' }],
    }).items;

    expect(venue.distanceMeters).toBeNull();
    expect(venue.latitude).toBeNull();
  });
});

describe('collectCatalogFacets', () => {
  it('recorre el cursor, cuenta sedes y traduce el deporte', async () => {
    const pages: Record<string, unknown> = {
      '': {
        data: [
          {
            slug: 'a',
            name: 'A',
            city: 'Bogotá',
            sports: ['futbol'],
          },
          {
            slug: 'b',
            name: 'B',
            city: 'Bogotá',
            sports: ['futbol', 'padel'],
          },
        ],
        nextCursor: 'p2',
      },
      p2: {
        data: [
          {
            slug: 'c',
            name: 'C',
            city: 'Medellín',
            sports: ['padel'],
          },
        ],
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
      limit: PUBLIC_VENUES_MAX_PAGE_SIZE,
      cursor: null,
    });
    expect(fetchPage).toHaveBeenNthCalledWith(2, {
      limit: PUBLIC_VENUES_MAX_PAGE_SIZE,
      cursor: 'p2',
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
    transport = installTransport(() => ({
      status: 200,
      data: { data: [], nextCursor: null },
    }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('consulta el listado con filtros, cursor y cercanía', async () => {
    await fetchPublicVenues({
      city: 'Bogotá',
      sport: 'futbol',
      limit: 12,
      cursor: 'abc==',
      latitude: 4.65,
      longitude: -74.05,
    });

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/public/establishments');
    expect(request.method).toBe('get');
    expect(request.params).toEqual({
      city: 'Bogotá',
      sport: 'futbol',
      limit: 12,
      cursor: 'abc==',
      latitude: 4.65,
      longitude: -74.05,
    });
  });

  it('consulta la ficha por slug codificado y omite coordenadas inválidas', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { slug: 'sede-norte' },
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
        data: {
          data: [
            {
              slug: 'sede-1',
              name: 'Sede 1',
              city: 'Bogotá',
              sports: ['futbol'],
            },
          ],
          nextCursor: null,
        },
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
