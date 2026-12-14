/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  picked: null as string | null,
  venues: [] as Array<{ id: string }>,
  fetchVenueCapabilities: vi.fn(),
}));

vi.mock('./activeVenue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./activeVenue')>()),
  useActiveEstablishmentId: () => deps.picked,
}));

vi.mock('./useOwnerCourts', () => ({
  useOwnerCourts: () => ({ venues: deps.venues }),
}));

vi.mock('../api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/subscriptions')>();
  return { ...actual, fetchVenueCapabilities: deps.fetchVenueCapabilities };
});

import { ApiError } from '../api/client';
import { useOwnerPlan } from './useOwnerPlan';

let client: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  deps.picked = null;
  deps.venues = [{ id: 'est-1' }, { id: 'est-2' }];
  deps.fetchVenueCapabilities
    .mockReset()
    .mockImplementation(async (establishmentId: string) => ({
      establishmentId,
      plan: { id: 'premium', name: 'Premium' },
      capabilities: ['eventos.gestionar'],
    }));
});

describe('useOwnerPlan', () => {
  it('usa la sede elegida cuando pertenece al dueño', async () => {
    deps.picked = 'est-2';

    const { result } = renderHook(() => useOwnerPlan(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.establishmentId).toBe('est-2');
    expect(deps.fetchVenueCapabilities).toHaveBeenCalledWith('est-2');
    expect(result.current.plan).toEqual({ id: 'premium', name: 'Premium' });
    expect(result.current.capabilities).toEqual(['eventos.gestionar']);
    expect(result.current.error).toBeNull();
  });

  it('cae a la primera sede si la elegida ya no existe', async () => {
    deps.picked = 'est-9';

    const { result } = renderHook(() => useOwnerPlan(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.establishmentId).toBe('est-1');
    expect(deps.fetchVenueCapabilities).toHaveBeenCalledWith('est-1');
  });

  it('sin sedes no inventa plan ni consulta la API', () => {
    deps.venues = [];

    const { result } = renderHook(() => useOwnerPlan(), { wrapper });

    expect(result.current).toMatchObject({
      establishmentId: null,
      plan: null,
      capabilities: [],
      isLoading: false,
      error: null,
    });
    expect(deps.fetchVenueCapabilities).not.toHaveBeenCalled();
  });

  it('no reintenta un 403 y expone el error sin plan', async () => {
    deps.fetchVenueCapabilities.mockRejectedValue(
      new ApiError(403, { status: 403, code: 'CAPABILITY_DENIED', message: 'x' }),
    );

    const { result } = renderHook(() => useOwnerPlan(), { wrapper });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.plan).toBeNull();
    expect(deps.fetchVenueCapabilities).toHaveBeenCalledTimes(1);
  });

  it('reintenta una vez un 5xx antes de rendirse', async () => {
    deps.fetchVenueCapabilities.mockRejectedValue(
      new ApiError(500, { status: 500, code: 'ERROR', message: 'x' }),
    );

    const { result } = renderHook(() => useOwnerPlan(), { wrapper });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(deps.fetchVenueCapabilities).toHaveBeenCalledTimes(2);
  });
});
