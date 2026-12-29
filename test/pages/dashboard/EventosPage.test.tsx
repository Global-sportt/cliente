/** @vitest-environment jsdom */
import {
  competition,
  makeCases,
  makeVenue,
  makeSnapshot,
  makeSports,
  makeSnapshot2,
} from './mocks/EventosPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  venue: {} as Record<string, unknown>,
  permissions: {} as Record<string, unknown>,
  capabilities: {} as Record<string, unknown>,
  sports: {} as Record<string, unknown>,
  competitions: {} as Record<string, unknown>,
}));

vi.mock('../../../src/dashboard/useVenueData', () => ({ useVenueData: () => state.venue }));
vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => state.permissions,
}));
vi.mock('../../../src/auth/useCapabilities', () => ({
  useCapabilities: () => state.capabilities,
}));
vi.mock('../../../src/dashboard/useEventos', () => ({
  useEventSports: () => state.sports,
  useCompetitions: () => state.competitions,
  useAuthorizedEventVenues: () => ({ authorized: [], isLoading: false }),
}));

import { ToastProvider } from '../../../src/components/ToastProvider';
import { EventosPage } from '../../../src/pages/dashboard/EventosPage';

afterEach(cleanup);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={makeCases()}>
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
      snapshot: makeSnapshot2(),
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
