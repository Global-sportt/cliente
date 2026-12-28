/** @vitest-environment jsdom */
import {
  sampleData,
  makeMockResetResponse,
  makeMockResetResponse2,
  mockUseEventSports,
  makePublishedUseCompetitions,
  makeUseAuthorizedEventVenues,
} from './mocks/useEventos.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const api = vi.hoisted(() => ({
  fetchSports: vi.fn(),
  fetchCompetitions: vi.fn(),
  fetchCompetition: vi.fn(),
  fetchPlayerCompetitions: vi.fn(),
}));

vi.mock('../../src/api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/eventos')>();
  return {
    ...actual,
    fetchSports: api.fetchSports,
    fetchCompetitions: api.fetchCompetitions,
    fetchCompetition: api.fetchCompetition,
    fetchPlayerCompetitions: api.fetchPlayerCompetitions,
  };
});

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: initialStateData.status }),
}));

import { sportPreset } from '../../src/eventos/model';
import {
  useAuthorizedEventVenues,
  useCompetitionDetail,
  useCompetitions,
  useEventSports,
  usePlayerCompetitions,
} from '../../src/dashboard/useEventos';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

afterEach(cleanup);

beforeEach(() => {
  api.fetchSports.mockReset().mockResolvedValue(makeMockResetResponse());
  api.fetchCompetitions.mockReset().mockResolvedValue([]);
  api.fetchCompetition.mockReset().mockResolvedValue(makeMockResetResponse2());
  api.fetchPlayerCompetitions.mockReset().mockResolvedValue([]);
});

describe('useEventos', () => {
  it('consulta el catálogo de deportes de la sede', async () => {
    const { result } = renderHook(() => useEventSports(mockUseEventSports), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.fetchSports).toHaveBeenCalledWith('est-1');
    expect(sportPreset(result.current.data?.[0].code).modality).toBe('teams');
  });

  it('no consulta sin sede activa', () => {
    const { result } = renderHook(() => useEventSports(undefined), { wrapper });

    expect(result.current.fetchStatus).toBe('idle');
    expect(api.fetchSports).not.toHaveBeenCalled();
  });

  it('pasa los filtros de competencias a la API', async () => {
    const { result } = renderHook(
      () => useCompetitions(mockUseEventSports, makePublishedUseCompetitions()),
      { wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.fetchCompetitions).toHaveBeenCalledWith('est-1', {
      status: 'published',
      sportCode: 'padel',
    });
  });

  it('carga el detalle solo con sede y competencia', async () => {
    const { result } = renderHook(() => useCompetitionDetail(mockUseEventSports, sampleData.c1Id), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.fetchCompetition).toHaveBeenCalledWith('est-1', 'c1');
  });

  it('consulta la vitrina del jugador con deporte opcional', async () => {
    const { result } = renderHook(() => usePlayerCompetitions(mockUseEventSports, sampleData.tenis), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.fetchPlayerCompetitions).toHaveBeenCalledWith('est-1', 'tenis');
  });

  it('autoriza las sedes con permiso de gestión de eventos', () => {
    const { result } = renderHook(() => useAuthorizedEventVenues(makeUseAuthorizedEventVenues()), {
      wrapper,
    });

    expect(result.current.authorized).toEqual(['est-1', 'est-2']);
    expect(result.current.isLoading).toBe(false);
  });
});
