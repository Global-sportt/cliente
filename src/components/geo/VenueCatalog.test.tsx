/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicVenueSummary } from '../../api/geo';
import { VenueCatalog } from './VenueCatalog';

const api = vi.hoisted(() => ({
  fetchPublicVenues: vi.fn(),
  fetchPublicCatalogFilters: vi.fn(),
}));

const geo = vi.hoisted(() => ({
  requestGeolocation: vi.fn(),
  geolocationSupported: vi.fn(() => true),
}));

vi.mock('../../api/geo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/geo')>();
  return {
    ...actual,
    fetchPublicVenues: api.fetchPublicVenues,
    fetchPublicCatalogFilters: api.fetchPublicCatalogFilters,
  };
});

vi.mock('../../lib/geolocation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/geolocation')>();
  return {
    ...actual,
    requestGeolocation: geo.requestGeolocation,
    geolocationSupported: geo.geolocationSupported,
  };
});

function venue(overrides: Partial<PublicVenueSummary> = {}): PublicVenueSummary {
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

function page(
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

function renderCatalog(
  props: Partial<Parameters<typeof VenueCatalog>[0]> = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <VenueCatalog
          mode="catalog"
          canonicalPath="/sedes"
          {...props}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchPublicCatalogFilters.mockResolvedValue({
    cities: [{ slug: 'bogota', name: 'Bogotá', count: 2 }],
    sports: [{ slug: 'futbol', name: 'Fútbol', count: 2 }],
  });
  api.fetchPublicVenues.mockResolvedValue(page([]));
});

afterEach(cleanup);

describe('VenueCatalog', () => {
  it('muestra la distancia del servicio y pide la página siguiente', async () => {
    api.fetchPublicVenues
      .mockResolvedValueOnce(
        page([venue({ distanceKm: 0.35 })], { total: 2, totalPages: 2 }),
      )
      .mockResolvedValueOnce(
        page([venue({ slug: 'sede-sur', name: 'Sede Sur', distanceKm: 1.52 })], {
          page: 2,
          total: 2,
          totalPages: 2,
        }),
      );

    renderCatalog();

    expect(await screen.findByText('Sede Norte')).toBeTruthy();
    expect(screen.getByText('A 350 m de ti')).toBeTruthy();
    expect(screen.getByText('Mostrando 1 de 2 sedes.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cargar más sedes' }));

    expect(await screen.findByText('Sede Sur')).toBeTruthy();
    expect(screen.getByText('A 1,5 km de ti')).toBeTruthy();
    expect(api.fetchPublicVenues).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
    );
  });

  it('no pide más páginas cuando el contrato informa una sola', async () => {
    api.fetchPublicVenues.mockResolvedValue(page([venue()], { total: 1 }));

    renderCatalog();

    expect(await screen.findByText('Sede Norte')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cargar más sedes' })).toBeNull();
  });

  it('si se niega la ubicación, sigue mostrando el catálogo sin distancias', async () => {
    api.fetchPublicVenues.mockResolvedValue(page([venue()]));
    const { GeolocationError } = await import('../../lib/geolocation');
    geo.requestGeolocation.mockRejectedValue(new GeolocationError('denied'));

    renderCatalog();

    expect(await screen.findByText('Sede Norte')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi ubicación' }));

    expect(
      await screen.findByText(/No autorizaste compartir tu ubicación/),
    ).toBeTruthy();
    expect(screen.getByText('Sede Norte')).toBeTruthy();
    expect(screen.queryByText(/de ti$/)).toBeNull();
    expect(api.fetchPublicVenues).toHaveBeenCalledWith(
      expect.objectContaining({ latitude: null, longitude: null }),
    );
  });

  it('envía el nombre de la ciudad y muestra 404 cuando no hay sedes', async () => {
    renderCatalog({
      mode: 'city',
      fixedCity: 'bogota',
      canonicalPath: '/sedes/ciudad/bogota',
    });

    expect(
      await screen.findByText('No encontramos sedes en Bogotá'),
    ).toBeTruthy();
    expect(api.fetchPublicVenues).toHaveBeenCalledWith(
      expect.objectContaining({ city: 'Bogotá', page: 1 }),
    );
  });

  it('usa las facetas derivadas para el selector de deportes', async () => {
    api.fetchPublicVenues.mockResolvedValue(page([venue()]));

    renderCatalog();

    expect(await screen.findByText('Sede Norte')).toBeTruthy();
    expect(
      screen.getByRole('option', { name: 'Fútbol' }),
    ).toBeTruthy();
  });

  it('aplica los filtros con el nombre de la ciudad y el slug del deporte', async () => {
    api.fetchPublicVenues.mockResolvedValue(page([]));

    renderCatalog();

    // Las opciones llegan con las facetas del API: sin esperarlas, el select
    // no tiene el valor que se quiere elegir.
    await screen.findByRole('option', { name: 'Bogotá' });
    fireEvent.change(screen.getByLabelText('Ciudad'), {
      target: { value: 'bogota' },
    });
    fireEvent.change(screen.getByLabelText('Deporte'), {
      target: { value: 'futbol' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }));

    await waitFor(() =>
      expect(api.fetchPublicVenues).toHaveBeenLastCalledWith(
        expect.objectContaining({ city: 'Bogotá', sport: 'futbol', page: 1 }),
      ),
    );
    expect(screen.getByRole('link', { name: 'Limpiar filtros' })).toBeTruthy();
  });

  it('pide ubicación solo tras el clic y permite quitarla', async () => {
    api.fetchPublicVenues.mockResolvedValue(page([venue()]));
    geo.requestGeolocation.mockResolvedValue({
      latitude: 4.65,
      longitude: -74.05,
    });

    renderCatalog();

    expect(await screen.findByText('Sede Norte')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi ubicación' }));

    await waitFor(() =>
      expect(api.fetchPublicVenues).toHaveBeenLastCalledWith(
        expect.objectContaining({ latitude: 4.65, longitude: -74.05 }),
      ),
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Quitar ubicación' }));

    await waitFor(() =>
      expect(api.fetchPublicVenues).toHaveBeenLastCalledWith(
        expect.objectContaining({ latitude: null, longitude: null }),
      ),
    );
  });

  it('muestra el error del catálogo y reintenta la misma búsqueda', async () => {
    api.fetchPublicVenues.mockRejectedValue(new Error('caído'));

    renderCatalog();

    expect(
      await screen.findByText('Reintentar', {}, { timeout: 4000 }),
    ).toBeTruthy();

    api.fetchPublicVenues.mockResolvedValue(page([venue()]));
    fireEvent.click(screen.getByText('Reintentar'));

    expect(await screen.findByText('Sede Norte')).toBeTruthy();
  });

  it('una página de deporte sin resultados ofrece quitar los filtros', async () => {
    renderCatalog({
      mode: 'sport',
      fixedSport: 'padel',
      canonicalPath: '/sedes/deporte/padel',
    });

    expect(
      await screen.findByText('No encontramos canchas de Padel'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Quitar filtros' })).toBeTruthy();
    expect(screen.queryByLabelText('Deporte')).toBeNull();
  });

  it('sin facetas no inventa el directorio de ciudades ni deportes', async () => {
    api.fetchPublicCatalogFilters.mockResolvedValue({ cities: [], sports: [] });
    api.fetchPublicVenues.mockResolvedValue(page([venue()]));

    renderCatalog();

    expect(await screen.findByText('Sede Norte')).toBeTruthy();
    expect(
      screen.queryByRole('navigation', { name: 'Explorar por ciudad y deporte' }),
    ).toBeNull();
    expect(screen.queryByRole('link', { name: 'Limpiar filtros' })).toBeNull();
  });
});
