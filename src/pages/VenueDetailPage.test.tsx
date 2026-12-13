/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { VenueDetailPage } from './VenueDetailPage';

const api = vi.hoisted(() => ({ fetchPublicVenue: vi.fn() }));

vi.mock('../api/geo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/geo')>();
  return { ...actual, fetchPublicVenue: api.fetchPublicVenue };
});

function renderDetail() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <MemoryRouter initialEntries={['/sedes/sede-norte']}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route path="/sedes/:slug" element={<VenueDetailPage />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

describe('VenueDetailPage', () => {
  it('muestra ficha pública con horarios, fotos, mapa y respaldo de marca', async () => {
    api.fetchPublicVenue.mockResolvedValue({
      slug: 'sede-norte',
      name: 'Sede Norte',
      city: 'Bogotá',
      address: 'Calle 100 # 15-20',
      contactPhone: '+57 300 123 4567',
      contactEmail: 'hola@sede.test',
      timezone: 'America/Bogota',
      currency: 'COP',
      latitude: 4.65,
      longitude: -74.05,
      distanceMeters: null,
      sports: ['futbol', 'padel'],
      photos: ['https://cdn.example/cancha.jpg'],
      spaces: [
        {
          id: 'space-1',
          name: 'Cancha principal',
          sport: 'futbol',
          operatingHours: [
            { dayOfWeek: 1, opensAtMinutes: 360, closesAtMinutes: 720 },
          ],
        },
      ],
    });

    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    expect(screen.getByText('Bogotá · Calle 100 # 15-20')).toBeTruthy();
    expect(screen.getByText('Lunes')).toBeTruthy();
    expect(screen.getByText('06:00–12:00')).toBeTruthy();
    expect(screen.getByAltText('Sede Norte — foto 1')).toBeTruthy();
    expect(
      screen.getByTitle('Ubicación de Sede Norte en el mapa'),
    ).toBeTruthy();
    expect(screen.getAllByAltText('Global Sport')).toHaveLength(2);
    expect(
      screen.getAllByRole('link', { name: 'Reservar en la app' }),
    ).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Usar la app' })).toHaveLength(3);
  });

  it('renderiza 404 cuando la sede no existe o está inactiva', async () => {
    api.fetchPublicVenue.mockRejectedValue(
      new ApiError(404, {
        status: 404,
        code: 'ESTABLISHMENT_NOT_FOUND',
        message: 'El establecimiento no existe o no está disponible.',
      }),
    );

    renderDetail();

    expect(
      await screen.findByRole('heading', { name: 'No encontramos esta sede' }),
    ).toBeTruthy();
    expect(screen.getByText('Ver todas las sedes')).toBeTruthy();
  });

  it('no renderiza mapa cuando el servicio no tiene coordenadas vigentes', async () => {
    api.fetchPublicVenue.mockResolvedValue({
      slug: 'sede-norte',
      name: 'Sede Norte',
      city: null,
      address: null,
      contactPhone: null,
      contactEmail: null,
      timezone: 'America/Bogota',
      currency: 'COP',
      latitude: null,
      longitude: null,
      sports: [],
      photos: [],
      spaces: [],
    });

    renderDetail();

    expect(
      await screen.findByText(
        'Esta sede todavía no tiene coordenadas públicas para mostrar el mapa.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Horarios por confirmar.')).toBeTruthy();
  });
});
