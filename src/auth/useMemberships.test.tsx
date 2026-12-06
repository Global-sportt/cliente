/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ status: 'authenticated' as 'authenticated' | 'anonymous' }));
const api = vi.hoisted(() => ({ fetchMyEstablishments: vi.fn() }));

vi.mock('./AuthProvider', () => ({ useAuth: () => ({ status: auth.status }) }));

vi.mock('../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/establishments')>();
  return { ...actual, fetchMyEstablishments: api.fetchMyEstablishments };
});

import { useMemberships } from './useMemberships';

afterEach(cleanup);

const venues = [
  { id: 'est-1', name: 'Sede Norte', slug: 'norte', status: 'active' as const, groups: ['owner'] },
  { id: 'est-2', name: 'Sede Sur', slug: 'sur', status: 'active' as const, groups: ['staff'] },
];

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useMemberships', () => {
  beforeEach(() => {
    auth.status = 'authenticated';
    api.fetchMyEstablishments.mockReset();
  });

  it('lista las membresías del usuario', async () => {
    api.fetchMyEstablishments.mockResolvedValue(venues);

    const { result } = renderHook(() => useMemberships(), { wrapper });

    await waitFor(() => expect(result.current.memberships).toHaveLength(2));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.memberships.map((venue) => venue.name)).toEqual([
      'Sede Norte',
      'Sede Sur',
    ]);
  });

  it('filtra por la sede pedida', async () => {
    api.fetchMyEstablishments.mockResolvedValue(venues);

    const { result } = renderHook(() => useMemberships('est-2'), { wrapper });

    await waitFor(() => expect(result.current.memberships).toHaveLength(1));
    expect(result.current.memberships[0].id).toBe('est-2');
  });

  it('sin sesión no consulta la API y queda vacío', () => {
    auth.status = 'anonymous';

    const { result } = renderHook(() => useMemberships(), { wrapper });

    expect(result.current.memberships).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(api.fetchMyEstablishments).not.toHaveBeenCalled();
  });

  it('expone el error de carga', async () => {
    const { ApiError } = await import('../api/client');
    api.fetchMyEstablishments.mockRejectedValue(
      new ApiError(403, { status: 403, code: 'FORBIDDEN', message: 'falló' }),
    );

    const { result } = renderHook(() => useMemberships(), { wrapper });

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.memberships).toEqual([]);
  });
});
