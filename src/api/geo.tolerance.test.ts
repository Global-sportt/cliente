/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import {
  collectCatalogFacets,
  fetchPublicCatalogFilters,
  normalizeVenueDetail,
  normalizeVenueList,
  normalizeVenueSummary,
} from './geo';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

describe('catálogo público: entradas incompletas', () => {
  it('descarta sedes sin slug o sin nombre y completa la página', () => {
    expect(normalizeVenueSummary({ name: 'Sin slug' })).toBeNull();
    expect(normalizeVenueSummary({ slug: 'sin-nombre' })).toBeNull();

    const page = normalizeVenueList({ items: [{ slug: 'x' }, { slug: 'ok', name: 'Ok' }] });

    expect(page.items.map((item) => item.slug)).toEqual(['ok']);
    expect(page).toMatchObject({ page: 1, pageSize: 12, total: 1, totalPages: 1 });
  });

  it('no inventa totalPages cuando el contrato no lo envía y no hay sedes', () => {
    const page = normalizeVenueList({ items: [], total: 0 });

    expect(page.totalPages).toBe(0);
    expect(page.total).toBe(0);
  });

  it('normaliza una ficha vacía sin romper el tipado', () => {
    const detail = normalizeVenueDetail(null);

    expect(detail).toMatchObject({ id: '', slug: '', name: '', spaces: [] });
  });
});

describe('facetas del catálogo', () => {
  it('cuenta repetidos, traduce deportes conocidos y descarta vacíos', async () => {
    const pages = [
      {
        items: [
          { slug: 'a', name: 'A', city: 'Cali', sports: ['futbol', 'futbol', ''] },
          { slug: 'b', name: 'B', city: 'Cali', sports: ['rugby'] },
        ],
        page: 1,
        pageSize: 12,
        total: 2,
        totalPages: 2,
      },
      {
        items: [{ slug: 'c', name: 'C', city: null, sports: [] }],
        page: 2,
        pageSize: 12,
        total: 2,
        totalPages: 2,
      },
    ];
    let calls = 0;

    const facets = await collectCatalogFacets(async () => {
      const page = pages[Math.min(calls, pages.length - 1)];
      calls += 1;
      return page as never;
    });

    expect(calls).toBe(2);
    expect(facets.cities).toEqual([{ slug: 'cali', name: 'Cali', count: 2 }]);
    const futbol = facets.sports.find((item) => item.slug === 'futbol');
    expect(futbol).toMatchObject({ name: 'Fútbol', count: 2 });
    // Sin etiqueta conocida se conserva el slug, nunca se inventa un nombre.
    expect(facets.sports.find((item) => item.slug === 'rugby')?.name).toBe('rugby');
    expect(facets.sports.some((item) => item.slug === '')).toBe(false);
  });

  it('normaliza filtros del API y descarta opciones sin slug', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: {
        cities: [null, { slug: '' }, { slug: 'cali' }, { slug: 'bogota', name: 'Bogotá', count: 3 }],
        sports: 'no',
      },
    }));

    const filters = await fetchPublicCatalogFilters();

    expect(filters.cities).toEqual([
      { slug: 'cali', name: 'cali' },
      { slug: 'bogota', name: 'Bogotá', count: 3 },
    ]);
    expect(filters.sports).toEqual([]);
  });
});
