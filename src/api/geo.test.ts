import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildVenuesQueryParams,
  fetchPublicCatalogFilters,
  fetchPublicVenue,
  fetchPublicVenues,
  normalizeVenuePage,
  PUBLIC_VENUES_PAGE_SIZE,
} from './geo';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

describe('buildVenuesQueryParams', () => {
  it('omite filtros vacíos y normaliza la paginación', () => {
    expect(
      buildVenuesQueryParams({
        city: '  ',
        sport: null,
        page: 0,
        pageSize: 0,
      }),
    ).toEqual({ page: 1, pageSize: PUBLIC_VENUES_PAGE_SIZE });
  });

  it('incluye coordenadas válidas y descarta las fuera de rango', () => {
    expect(
      buildVenuesQueryParams({
        city: 'bogota',
        sport: 'futbol',
        page: 2.9,
        pageSize: 200,
        latitude: 4.65,
        longitude: -74.05,
      }),
    ).toEqual({
      city: 'bogota',
      sport: 'futbol',
      page: 2,
      pageSize: 48,
      latitude: 4.65,
      longitude: -74.05,
    });

    expect(
      buildVenuesQueryParams({
        latitude: 120,
        longitude: 300,
      }),
    ).toEqual({ page: 1, pageSize: PUBLIC_VENUES_PAGE_SIZE });
  });
});

describe('normalizeVenuePage', () => {
  it('deriva totales cuando la API no los envía', () => {
    expect(
      normalizeVenuePage({
        items: [
          {
            id: 'v1',
            slug: 'sede-1',
            name: 'Sede 1',
            city: 'Bogotá',
            address: null,
            sports: ['futbol'],
            distanceKm: null,
            logoUrl: null,
            primaryColor: null,
            secondaryColor: null,
            bannerUrl: null,
            photoUrl: null,
          },
        ],
      }),
    ).toMatchObject({
      page: 1,
      pageSize: PUBLIC_VENUES_PAGE_SIZE,
      total: 1,
      totalPages: 1,
    });
  });

  it('acepta una página vacía', () => {
    expect(normalizeVenuePage({ total: 0, page: 1, pageSize: 12 })).toEqual({
      items: [],
      page: 1,
      pageSize: 12,
      total: 0,
      totalPages: 0,
    });
  });
});

describe('catálogo público API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => ({
      status: 200,
      data: { items: [], total: 0, page: 1, pageSize: 12, totalPages: 0 },
    }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('consulta el listado con filtros y cercanía', async () => {
    await fetchPublicVenues({
      city: 'bogota',
      sport: 'futbol',
      page: 2,
      latitude: 4.65,
      longitude: -74.05,
    });

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/public/establishments');
    expect(request.method).toBe('get');
    expect(request.params).toEqual({
      city: 'bogota',
      sport: 'futbol',
      page: 2,
      pageSize: 12,
      latitude: 4.65,
      longitude: -74.05,
    });
  });

  it('consulta la ficha por slug codificado', async () => {
    transport.setHandler(() => ({ status: 200, data: { slug: 'sede-norte' } }));
    await fetchPublicVenue('sede norte/centro');
    expect(transport.requests.at(-1)!.url).toBe(
      '/public/establishments/sede%20norte%2Fcentro',
    );
  });

  it('normaliza la respuesta de filtros y tolera campos ausentes', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { cities: [{ slug: 'bogota', name: 'Bogotá' }] },
    }));

    await expect(fetchPublicCatalogFilters()).resolves.toEqual({
      cities: [{ slug: 'bogota', name: 'Bogotá' }],
      sports: [],
    });
    expect(transport.requests.at(-1)!.url).toBe(
      '/public/establishments/filters',
    );
  });
});
