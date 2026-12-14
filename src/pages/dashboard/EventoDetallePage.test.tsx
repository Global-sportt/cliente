/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompetitionSummary } from '../../api/eventos';

const state = vi.hoisted(() => ({
  venue: {} as Record<string, unknown>,
  permissions: {} as Record<string, unknown>,
  capabilities: {} as Record<string, unknown>,
  sports: {} as Record<string, unknown>,
  competition: {} as Record<string, unknown>,
}));

vi.mock('../../dashboard/useVenueData', () => ({ useVenueData: () => state.venue }));
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => state.permissions,
}));
vi.mock('../../auth/useCapabilities', () => ({
  useCapabilities: () => state.capabilities,
}));
vi.mock('../../dashboard/useEventos', () => ({
  useCompetitionDetail: () => state.competition,
  useEventSports: () => state.sports,
}));
vi.mock('../../components/dashboard/eventos/EventoInscripciones', () => ({
  EventoInscripciones: () => <p>inscripciones-stub</p>,
}));
vi.mock('../../components/dashboard/eventos/EventoPartidos', () => ({
  EventoPartidos: () => <p>partidos-stub</p>,
}));
vi.mock('../../components/dashboard/eventos/EventoTabla', () => ({
  EventoTabla: () => <p>tabla-stub</p>,
}));
vi.mock('../../components/dashboard/eventos/EventoCalendario', () => ({
  EventoCalendario: () => <p>calendario-stub</p>,
}));
vi.mock('../../components/dashboard/eventos/EventoFormDialog', () => ({
  EventoFormDialog: () => <p>form-stub</p>,
}));

import { ToastProvider } from '../../components/ToastProvider';
import { EventoDetallePage } from './EventoDetallePage';

afterEach(cleanup);

const detail: CompetitionSummary = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: { id: 'sport-1', code: 'futbol', name: 'Fútbol' },
  name: 'Copa de Verano',
  modality: 'teams',
  status: 'published',
  visibility: 'public',
  venues: [{ establishmentId: 'est-1', name: 'Sede Norte', slug: 'norte', isPrimary: true }],
  registrationFeeMinor: '50000',
  currency: 'COP',
  tiebreakCriteria: ['puntos', 'goles_favor'],
  matchDurationMinutes: 90,
  phases: ['grupos', 'final'],
  prize: 'Trofeo',
  rules: 'Cinco jugadores por equipo.',
  registrationClosesAt: '2027-01-05T12:00:00.000Z',
  startsAt: '2027-01-10T12:00:00.000Z',
  endsAt: '2027-01-20T12:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  teamsCount: 4,
  registrationsCount: 4,
  matchesCount: 2,
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/panel/eventos/c1']}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <Routes>
            <Route path="/panel/eventos/:competitionId" element={<EventoDetallePage />} />
          </Routes>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const refetch = vi.fn();

beforeEach(() => {
  refetch.mockReset();
  state.venue = {
    establishmentId: 'est-1',
    venue: { id: 'est-1', name: 'Sede Norte' },
    venues: [{ id: 'est-1', name: 'Sede Norte' }],
    currency: 'COP',
    timeZone: 'America/Bogota',
  };
  state.permissions = {
    isLoading: false,
    requirePermission: vi.fn().mockReturnValue(true),
  };
  state.capabilities = {
    snapshot: { establishmentId: 'est-1', plan: { id: 'basic', name: 'Básico' }, capabilities: ['eventos.gestionar'] },
    hasCapability: () => true,
  };
  state.sports = { data: [{ id: 'sport-1', code: 'futbol', name: 'Fútbol' }] };
  state.competition = {
    data: detail,
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch,
  };
});

describe('EventoDetallePage', () => {
  it('muestra la configuración y las pestañas', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Copa de Verano' })).toBeTruthy();
    expect(screen.getByText('Trofeo')).toBeTruthy();
    expect(screen.getByText(/Cinco jugadores por equipo/)).toBeTruthy();
    expect(screen.getByText('puntos → goles_favor')).toBeTruthy();
    expect(screen.getByText('inscripciones-stub')).toBeTruthy();

    expect(screen.getByRole('tab', { name: 'Tabla' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Calendario' })).toBeTruthy();
  });

  it('oculta configurar cuando el plan no incluye eventos', () => {
    state.capabilities = {
      snapshot: { establishmentId: 'est-1', plan: { id: 'free', name: 'Gratuito' }, capabilities: [] },
      hasCapability: () => false,
    };

    renderPage();

    expect(screen.queryByRole('button', { name: 'Configurar' })).toBeNull();
    expect(screen.getByText(/no incluye eventos deportivos/)).toBeTruthy();
  });

  it('no ofrece configurar si no se pudo verificar el plan (500)', () => {
    state.capabilities = {
      snapshot: null,
      contractMissing: false,
      unverified: true,
      hasCapability: () => false,
    };

    renderPage();

    expect(screen.queryByRole('button', { name: 'Configurar' })).toBeNull();
    expect(screen.getByText(/No pudimos verificar el plan de esta sede/)).toBeTruthy();
    // La consulta sigue disponible: no es una denegación de la competencia.
    expect(screen.getByRole('heading', { name: 'Copa de Verano' })).toBeTruthy();
  });

  it('avisa cuando la competencia no se puede cargar', () => {
    state.competition = {
      data: undefined,
      isPending: false,
      isError: true,
      isFetching: false,
      error: new Error('sin acceso'),
      refetch,
    };

    renderPage();

    expect(screen.getByRole('heading', { name: 'Competencia no disponible' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a eventos' })).toBeTruthy();
  });
});
