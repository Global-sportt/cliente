/** @vitest-environment jsdom */
import {
  detail,
  makeCases,
  makeVenue,
  makeSnapshot,
  makeSports,
  makeSnapshot2,
} from './mocks/EventoDetallePage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  venue: {} as Record<string, unknown>,
  permissions: {} as Record<string, unknown>,
  capabilities: {} as Record<string, unknown>,
  sports: {} as Record<string, unknown>,
  competition: {} as Record<string, unknown>,
}));

vi.mock('../../../src/dashboard/useVenueData', () => ({ useVenueData: () => state.venue }));
vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => state.permissions,
}));
vi.mock('../../../src/auth/useCapabilities', () => ({
  useCapabilities: () => state.capabilities,
}));
vi.mock('../../../src/dashboard/useEventos', () => ({
  useCompetitionDetail: () => state.competition,
  useEventSports: () => state.sports,
}));
vi.mock('../../../src/components/dashboard/eventos/EventoInscripciones', () => ({
  EventoInscripciones: () => <p>inscripciones-stub</p>,
}));
vi.mock('../../../src/components/dashboard/eventos/EventoPartidos', () => ({
  EventoPartidos: () => <p>partidos-stub</p>,
}));
vi.mock('../../../src/components/dashboard/eventos/EventoTabla', () => ({
  EventoTabla: () => <p>tabla-stub</p>,
}));
vi.mock('../../../src/components/dashboard/eventos/EventoCalendario', () => ({
  EventoCalendario: () => <p>calendario-stub</p>,
}));
vi.mock('../../../src/components/dashboard/eventos/EventoFormDialog', () => ({
  EventoFormDialog: () => <p>form-stub</p>,
}));

import { ToastProvider } from '../../../src/components/ToastProvider';
import { EventoDetallePage } from '../../../src/pages/dashboard/EventoDetallePage';

afterEach(cleanup);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={makeCases()}>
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
  state.venue = makeVenue();
  state.permissions = {
    isLoading: false,
    requirePermission: vi.fn().mockReturnValue(true),
  };
  state.capabilities = {
    snapshot: makeSnapshot(),
    hasCapability: () => true,
  };
  state.sports = makeSports();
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
      snapshot: makeSnapshot2(),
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
