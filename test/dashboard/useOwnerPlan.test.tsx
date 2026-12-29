/** @vitest-environment jsdom */
import {
  makeVenues,
  makePlan,
  makeCapabilities,
  mockPicked,
  mockPicked2,
  makeCapabilityDeniedError,
  makeErrorError,
} from './mocks/useOwnerPlan.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  picked: null as string | null,
  venues: [] as Array<{ id: string }>,
  fetchVenueCapabilities: vi.fn(),
}));

vi.mock('../../src/dashboard/activeVenue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/dashboard/activeVenue')>()),
  useActiveEstablishmentId: () => deps.picked,
}));

vi.mock('../../src/dashboard/useOwnerCourts', () => ({
  useOwnerCourts: () => ({ venues: deps.venues }),
}));

vi.mock('../../src/api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/subscriptions')>();
  return { ...actual, fetchVenueCapabilities: deps.fetchVenueCapabilities };
});

import { ApiError } from '../../src/api/client';
import { useOwnerPlan } from '../../src/dashboard/useOwnerPlan';

let client: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  deps.picked = null;
  deps.venues = makeVenues();
  deps.fetchVenueCapabilities
    .mockReset()
    .mockImplementation(async (establishmentId: string) => ({
      establishmentId,
      plan: makePlan(),
      capabilities: makeCapabilities(),
    }));
});

describe('useOwnerPlan', () => {
  it('usa la sede elegida cuando pertenece al dueño', async () => {
    deps.picked = mockPicked;

    const { result } = renderHook(() => useOwnerPlan(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.establishmentId).toBe('est-2');
    expect(deps.fetchVenueCapabilities).toHaveBeenCalledWith('est-2');
    expect(result.current.plan).toEqual({ id: 'premium', name: 'Premium' });
    expect(result.current.capabilities).toEqual(['eventos.gestionar']);
    expect(result.current.error).toBeNull();
  });

  it('cae a la primera sede si la elegida ya no existe', async () => {
    deps.picked = mockPicked2;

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
      new ApiError(403, makeCapabilityDeniedError()),
    );

    const { result } = renderHook(() => useOwnerPlan(), { wrapper });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.plan).toBeNull();
    expect(deps.fetchVenueCapabilities).toHaveBeenCalledTimes(1);
  });

  it('reintenta una vez un 5xx antes de rendirse', async () => {
    deps.fetchVenueCapabilities.mockRejectedValue(
      new ApiError(500, makeErrorError()),
    );

    const { result } = renderHook(() => useOwnerPlan(), { wrapper });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(deps.fetchVenueCapabilities).toHaveBeenCalledTimes(2);
  });
});
