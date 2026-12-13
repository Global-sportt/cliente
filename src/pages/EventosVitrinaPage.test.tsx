/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Competition } from '../api/eventos';

const state = vi.hoisted(() => ({
  context: {} as Record<string, unknown>,
  permissions: {} as Record<string, unknown>,
  sports: {} as Record<string, unknown>,
  competitions: {} as Record<string, unknown>,
  profile: vi.fn(),
}));

vi.mock('../dashboard/useVenueContext', () => ({ useVenueContext: () => state.context }));
vi.mock('../auth/usePermissions', () => ({ usePermissions: () => state.permissions }));
vi.mock('../dashboard/useEventos', () => ({
  useEventSports: () => state.sports,
  usePlayerCompetitions: () => state.competitions,
}));
vi.mock('../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/establishments')>();
  return { ...actual, fetchPublicEstablishment: state.profile };
});

import { EventosVitrinaPage } from './EventosVitrinaPage';

afterEach(cleanup);

const publicEvent: Competition = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: { id: 's1', code: 'futbol', name: 'Fútbol' },
  name: 'Copa Abierta',
  modality: 'teams',
  status: 'published',
  visibility: 'public',
  venues: [{ establishmentId: 'est-1', name: 'Sede Norte', slug: 'norte', isPrimary: true }],
  registrationFeeMinor: '50000',
  currency: 'COP',
  tiebreakCriteria: [],
  matchDurationMinutes: 90,
  phases: ['grupos'],
  prize: 'Trofeo',
  rules: null,
  registrationClosesAt: '2027-01-05T12:00:00.000Z',
  startsAt: '2027-01-10T12:00:00.000Z',
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/eventos']}>
      <QueryClientProvider client={client}>
        <EventosVitrinaPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  state.context = {
    establishmentId: 'est-1',
    venues: [{ id: 'est-1', name: 'Sede Norte', slug: 'norte' }],
    timeZone: 'America/Bogota',
  };
  state.permissions = {
    requirePermission: vi.fn().mockReturnValue(true),
  };
  state.sports = { data: [{ id: 's1', code: 'futbol', name: 'Fútbol' }] };
  state.competitions = {
    data: [publicEvent],
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  };
  state.profile.mockReset().mockResolvedValue({
    name: 'Sede Norte',
    slug: 'norte',
    timezone: 'America/Bogota',
    currency: 'COP',
    address: null,
    city: 'Bogotá',
    contactPhone: null,
    contactEmail: null,
    cancellationPolicy: null,
    usagePolicy: null,
    rules: null,
  });
});

describe('EventosVitrinaPage', () => {
  it('muestra solo eventos públicos con ciudad, cupos y CTA', async () => {
    state.competitions = {
      ...state.competitions,
      data: [
        publicEvent,
        { ...publicEvent, id: 'c2', name: 'Copa Privada', visibility: 'private' },
        { ...publicEvent, id: 'c3', name: 'Copa Borrador', status: 'draft' },
      ],
    };
    renderPage();

    expect(await screen.findByText('Copa Abierta')).toBeTruthy();
    expect((await screen.findAllByText(/Bogotá/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Inscripción abierta/)).toBeTruthy();
    expect(screen.queryByText('Copa Privada')).toBeNull();
    expect(screen.queryByText('Copa Borrador')).toBeNull();
    expect(screen.getByRole('link', { name: 'Ver e inscribirme' }).getAttribute('href')).toBe(
      '/eventos/c1',
    );
  });

  it('explica el vacío sin eventos públicos', () => {
    state.competitions = { ...state.competitions, data: [] };
    renderPage();

    expect(screen.getByText(/No hay competencias públicas abiertas/)).toBeTruthy();
  });

  it('no muestra la vitrina sin permiso de lectura', () => {
    state.permissions = { requirePermission: vi.fn().mockReturnValue(false) };
    renderPage();

    expect(screen.getByText(/no tiene permiso para ver los eventos/)).toBeTruthy();
  });
});
