/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Competition } from '../../api/eventos';

const state = vi.hoisted(() => ({
  venue: {} as Record<string, unknown>,
  permissions: {} as Record<string, unknown>,
  capabilities: {} as Record<string, unknown>,
  sports: {} as Record<string, unknown>,
  competitions: {} as Record<string, unknown>,
}));

vi.mock('../../dashboard/useVenueData', () => ({ useVenueData: () => state.venue }));
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => state.permissions,
}));
vi.mock('../../auth/useCapabilities', () => ({
  useCapabilities: () => state.capabilities,
}));
vi.mock('../../dashboard/useEventos', () => ({
  useEventSports: () => state.sports,
  useCompetitions: () => state.competitions,
  useAuthorizedEventVenues: () => ({ authorized: [], isLoading: false }),
}));

import { ToastProvider } from '../../components/ToastProvider';
import { EventosPage } from './EventosPage';

afterEach(cleanup);

const competition: Competition = {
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
  tiebreakCriteria: ['puntos'],
  matchDurationMinutes: 90,
  phases: ['grupos'],
  prize: null,
  rules: null,
  registrationClosesAt: '2027-01-05T12:00:00.000Z',
  startsAt: null,
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/panel/eventos']}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <EventosPage />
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
    today: '2026-12-13',
  };
  state.permissions = {
    isLoading: false,
    requirePermission: vi.fn().mockReturnValue(true),
  };
  state.capabilities = {
    snapshot: { establishmentId: 'est-1', plan: { id: 'basic', name: 'Básico' }, capabilities: ['eventos.gestionar'] },
    hasCapability: () => true,
  };
  state.sports = {
    data: [{ id: 'sport-1', code: 'futbol', name: 'Fútbol' }],
  };
  state.competitions = {
    data: [competition],
    isPending: false,
    isError: false,
    isFetching: false,
    refetch,
    error: null,
  };
});

describe('EventosPage', () => {
  it('lista las competencias y refresca a pedido', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Eventos deportivos' })).toBeTruthy();
    expect(screen.getByText('Copa de Verano')).toBeTruthy();
    expect(screen.getByText('Publicada')).toBeTruthy();
    expect(screen.getByText(/50\.000/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Refrescar' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('desactiva el alta cuando el plan no incluye eventos', () => {
    state.capabilities = {
      snapshot: { establishmentId: 'est-1', plan: { id: 'free', name: 'Gratuito' }, capabilities: [] },
      hasCapability: () => false,
    };

    renderPage();

    const create = screen.getByRole('button', { name: /Nueva competencia/ }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    expect(screen.getByText(/no incluye la capacidad/)).toBeTruthy();
  });

  it('no ofrece el alta cuando el endpoint de capacidades no existe (404)', () => {
    state.capabilities = {
      snapshot: null,
      contractMissing: true,
      unverified: true,
      hasCapability: () => false,
    };

    renderPage();

    const create = screen.getByRole('button', { name: /Nueva competencia/ }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
  });

  it('no ofrece el alta si no se pudo verificar el plan (500) y conserva el histórico', () => {
    state.capabilities = {
      snapshot: null,
      contractMissing: false,
      unverified: true,
      hasCapability: () => false,
    };

    renderPage();

    const create = screen.getByRole('button', { name: /Nueva competencia/ }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    expect(screen.getByText(/No pudimos verificar el plan de esta sede/)).toBeTruthy();
    // La lectura no es una denegación: el histórico y los filtros siguen.
    expect(screen.getByText('Copa de Verano')).toBeTruthy();
  });

  it('explica la falta de permiso de lectura', () => {
    state.permissions = {
      isLoading: false,
      requirePermission: vi.fn().mockReturnValue(false),
    };

    renderPage();

    expect(screen.getByText(/no incluye la lectura de eventos/)).toBeTruthy();
  });

  it('muestra el vacío cuando no hay competencias', () => {
    state.competitions = {
      data: [],
      isPending: false,
      isError: false,
      isFetching: false,
      refetch,
      error: null,
    };

    renderPage();

    expect(screen.getByText(/Todavía no hay competencias/)).toBeTruthy();
  });
});
