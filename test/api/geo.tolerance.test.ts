/** @vitest-environment jsdom */
import {
  makeVenueSummaryInput,
  makeVenueSummaryInput2,
  makeVenueListInput,
  makeVenueListInput2,
  makePages,
  makeHttp200Cities,
} from './mocks/geo.tolerance.mock';
import { afterEach, describe, expect, it } from 'vitest';
import {
  collectCatalogFacets,
  fetchPublicCatalogFilters,
  normalizeVenueDetail,
  normalizeVenueList,
  normalizeVenueSummary,
} from '../../src/api/geo';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

describe('catálogo público: entradas incompletas', () => {
  it('descarta sedes sin slug o sin nombre y completa la página', () => {
    expect(normalizeVenueSummary(makeVenueSummaryInput())).toBeNull();
    expect(normalizeVenueSummary(makeVenueSummaryInput2())).toBeNull();

    const page = normalizeVenueList(makeVenueListInput());

    expect(page.items.map((item) => item.slug)).toEqual(['ok']);
    expect(page).toMatchObject({ page: 1, pageSize: 12, total: 1, totalPages: 1 });
  });

  it('no inventa totalPages cuando el contrato no lo envía y no hay sedes', () => {
    const page = normalizeVenueList(makeVenueListInput2());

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
    const pages = makePages();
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
    transport = installTransport(() => (makeHttp200Cities()));

    const filters = await fetchPublicCatalogFilters();

    expect(filters.cities).toEqual([
      { slug: 'cali', name: 'cali' },
      { slug: 'bogota', name: 'Bogotá', count: 3 },
    ]);
    expect(filters.sports).toEqual([]);
  });
});
