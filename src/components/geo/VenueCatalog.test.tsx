/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
    slug: 'sede-norte',
    name: 'Sede Norte',
    city: 'Bogotá',
    address: 'Calle 100',
    latitude: 4.65,
    longitude: -74.05,
    distanceMeters: null,
    sports: ['futbol'],
    photos: [],
    spacesCount: 1,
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
  api.fetchPublicVenues.mockResolvedValue({
    items: [],
    nextCursor: null,
    total: 0,
  });
});

afterEach(cleanup);

describe('VenueCatalog', () => {
  it('muestra la distancia del servicio y pide el siguiente cursor', async () => {
    api.fetchPublicVenues
      .mockResolvedValueOnce({
        items: [venue({ distanceMeters: 350 })],
        nextCursor: 'cursor-2',
        total: 2,
      })
      .mockResolvedValueOnce({
        items: [venue({ slug: 'sede-sur', name: 'Sede Sur', distanceMeters: 1520 })],
        nextCursor: null,
        total: 2,
      });

    renderCatalog();

    expect(await screen.findByText('Sede Norte')).toBeTruthy();
    expect(screen.getByText('A 350 m de ti')).toBeTruthy();
    expect(screen.getByText('Mostrando 1 de 2 sedes.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cargar más sedes' }));

    expect(await screen.findByText('Sede Sur')).toBeTruthy();
    expect(screen.getByText('A 1,5 km de ti')).toBeTruthy();
    expect(api.fetchPublicVenues).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: 'cursor-2' }),
    );
  });

  it('si se niega la ubicación, sigue mostrando el catálogo sin distancias', async () => {
    api.fetchPublicVenues.mockResolvedValue({
      items: [venue()],
      nextCursor: null,
      total: 1,
    });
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
      expect.objectContaining({ city: 'Bogotá', cursor: null }),
    );
  });

  it('usa las facetas derivadas para el selector de deportes', async () => {
    api.fetchPublicVenues.mockResolvedValue({
      items: [venue()],
      nextCursor: null,
      total: 1,
    });

    renderCatalog();

    expect(await screen.findByText('Sede Norte')).toBeTruthy();
    expect(
      screen.getByRole('option', { name: 'Fútbol' }),
    ).toBeTruthy();
  });
});
