/** @vitest-environment jsdom */
import {
  mockRenderAt,
  mockRenderAt2,
  mockRenderAt3,
  mockRenderAt4,
  mockRenderAt5,
  makePublicCatalogFiltersResponse,
  mockRenderAt6,
  makePublicCatalogFiltersResponse2,
} from './mocks/catalogPages.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchPublicCatalogFilters: vi.fn(),
}));

vi.mock('../../src/api/geo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/geo')>();
  return {
    ...actual,
    fetchPublicCatalogFilters: api.fetchPublicCatalogFilters,
  };
});

vi.mock('../../src/components/geo/VenueCatalog', () => ({
  VenueCatalog: ({
    mode,
    fixedCity,
    fixedSport,
    canonicalPath,
  }: {
    mode: string;
    fixedCity?: string;
    fixedSport?: string;
    canonicalPath: string;
  }) => (
    <p>
      catálogo {mode} {fixedCity ?? fixedSport ?? 'todas'} en {canonicalPath}
    </p>
  ),
}));

import { CityVenuesPage } from '../../src/pages/CityVenuesPage';
import { SiteMapPage } from '../../src/pages/SiteMapPage';
import { SportVenuesPage } from '../../src/pages/SportVenuesPage';
import { VenuesPage } from '../../src/pages/VenuesPage';

afterEach(() => {
  cleanup();
  api.fetchPublicCatalogFilters.mockReset();
});

function renderAt(path: string, element: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route path="/sedes" element={element} />
          <Route path="/sedes/ciudad/:city" element={element} />
          <Route path="/sedes/deporte/:sport" element={element} />
          <Route path="/mapa-del-sitio" element={element} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('páginas públicas del catálogo', () => {
  it('el hub pide el catálogo completo y fija su ruta canónica', () => {
    renderAt(mockRenderAt, <VenuesPage />);
    expect(screen.getByText('catálogo catalog todas en /sedes')).toBeTruthy();
  });

  it('la ciudad normaliza el slug de la URL', () => {
    renderAt(mockRenderAt2, <CityVenuesPage />);
    expect(
      screen.getByText('catálogo city bogotá en /sedes/ciudad/bogot%C3%A1'),
    ).toBeTruthy();
  });

  it('una ciudad vacía responde 404 en vez de un catálogo sin filtro', () => {
    renderAt(mockRenderAt3, <CityVenuesPage />);
    expect(screen.getByText(/no existe/i)).toBeTruthy();
  });

  it('el deporte normaliza el slug de la URL', () => {
    renderAt(mockRenderAt4, <SportVenuesPage />);
    expect(
      screen.getByText('catálogo sport futbol en /sedes/deporte/futbol'),
    ).toBeTruthy();
  });

  it('un deporte vacío responde 404', () => {
    renderAt(mockRenderAt5, <SportVenuesPage />);
    expect(screen.getByText(/no existe/i)).toBeTruthy();
  });
});

describe('mapa del sitio', () => {
  it('publica ciudades, deportes, noticias y convocatorias', async () => {
    api.fetchPublicCatalogFilters.mockResolvedValue(makePublicCatalogFiltersResponse());

    renderAt(mockRenderAt6, <SiteMapPage />);

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Bogotá' })).toBeTruthy();
    });
    expect(screen.getByRole('link', { name: 'Fútbol' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Noticias de las sedes' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Convocatorias abiertas' })).toBeTruthy();
  });

  it('sin facetas explica que aún no hay contenido publicado', async () => {
    api.fetchPublicCatalogFilters.mockResolvedValue(makePublicCatalogFiltersResponse2());

    renderAt(mockRenderAt6, <SiteMapPage />);

    await waitFor(() => {
      expect(screen.getByText(/todavía no hay ciudades publicadas/i)).toBeTruthy();
    });
    expect(screen.getByText(/todavía no hay deportes publicados/i)).toBeTruthy();
  });
});
