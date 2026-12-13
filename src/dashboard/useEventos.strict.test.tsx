/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchSports: vi.fn(),
  fetchCompetitions: vi.fn(),
  fetchCompetition: vi.fn(),
  fetchPlayerCompetitions: vi.fn(),
  fetchPermissions: vi.fn(),
}));

vi.mock('../auth/guardMode', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../auth/guardMode')>();
  return { ...actual, authzGuardEnabled: true };
});

vi.mock('../api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/eventos')>();
  return {
    ...actual,
    fetchSports: api.fetchSports,
    fetchCompetitions: api.fetchCompetitions,
    fetchCompetition: api.fetchCompetition,
    fetchPlayerCompetitions: api.fetchPlayerCompetitions,
  };
});

vi.mock('../api/permissions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/permissions')>();
  return { ...actual, fetchPermissions: api.fetchPermissions };
});

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'authenticated' }),
}));

import {
  useAuthorizedEventVenues,
  useCompetitionDetail,
  useCompetitions,
  usePlayerCompetitions,
} from './useEventos';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const snapshot = (establishmentId: string, manage: boolean) => ({
  version: 'v1',
  establishmentId,
  role: 'owner' as const,
  membershipStatus: 'active' as const,
  isPlatformAdmin: false,
  permissions: manage ? { 'eventos:manage': 'establishment' as const } : {},
});

beforeEach(() => {
  api.fetchSports.mockReset().mockResolvedValue([]);
  api.fetchCompetitions.mockReset().mockResolvedValue([]);
  api.fetchCompetition.mockReset().mockResolvedValue({ id: 'c1' });
  api.fetchPlayerCompetitions.mockReset().mockResolvedValue([]);
  api.fetchPermissions
    .mockReset()
    .mockImplementation(async (venueId: string) =>
      snapshot(venueId, venueId === 'est-1'),
    );
});

describe('useEventos: consultas sin filtros', () => {
  it('no adjunta filtros vacíos al listado', async () => {
    const { result } = renderHook(() => useCompetitions('est-1'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.fetchCompetitions).toHaveBeenCalledWith('est-1', {});
  });

  it('deja el detalle en reposo sin sede o sin competencia', () => {
    const sinSede = renderHook(() => useCompetitionDetail(undefined, 'c1'), {
      wrapper,
    });
    const sinCompetencia = renderHook(() => useCompetitionDetail('est-1'), {
      wrapper,
    });

    expect(sinSede.result.current.fetchStatus).toBe('idle');
    expect(sinCompetencia.result.current.fetchStatus).toBe('idle');
    expect(api.fetchCompetition).not.toHaveBeenCalled();
  });

  it('consulta la vitrina sin deporte opcional', async () => {
    const { result } = renderHook(() => usePlayerCompetitions('est-1'), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.fetchPlayerCompetitions).toHaveBeenCalledWith('est-1', undefined);
  });
});

describe('useEventos: sedes autorizadas con guard estricto', () => {
  it('solo ofrece las sedes con eventos:manage de alcance establishment', async () => {
    const { result } = renderHook(() => useAuthorizedEventVenues(['est-1', 'est-2']), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.authorized).toEqual(['est-1']);
    expect(api.fetchPermissions).toHaveBeenCalledWith('est-1');
  });

  it('marca carga mientras los permisos están pendientes', () => {
    api.fetchPermissions.mockImplementation(() => new Promise(() => {}));

    const { result } = renderHook(() => useAuthorizedEventVenues(['est-3']), {
      wrapper,
    });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.authorized).toEqual([]);
  });
});
