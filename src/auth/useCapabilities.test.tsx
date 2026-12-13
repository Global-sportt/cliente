/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  strict: false,
  status: 'authenticated' as 'authenticated' | 'anonymous',
  fetchCapabilities: vi.fn(),
}));

vi.mock('../api/capabilities', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/capabilities')>();
  return { ...actual, fetchCapabilities: state.fetchCapabilities };
});
vi.mock('./AuthProvider', () => ({ useAuth: () => ({ status: state.status }) }));
vi.mock('./guardMode', () => ({
  get authzGuardEnabled() {
    return state.strict;
  },
}));

import { capabilitiesFixture } from './capabilitiesFixture';
import { useCapabilities } from './useCapabilities';

afterEach(() => {
  cleanup();
  state.fetchCapabilities.mockReset();
});

beforeEach(() => {
  state.strict = false;
  state.status = 'authenticated';
});

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function snapshot(overrides: Record<string, unknown> = {}) {
  return {
    establishmentId: 'est-1',
    plan: { id: 'basic', name: 'Básico' },
    permissions: {},
    capabilities: ['eventos.gestionar'],
    ...overrides,
  };
}

describe('useCapabilities', () => {
  it('con el guard apagado usa la fixture y no consulta la API', () => {
    const { result } = renderHook(() => useCapabilities('est-1'), { wrapper });

    expect(state.fetchCapabilities).not.toHaveBeenCalled();
    expect(result.current.context?.plan?.name).toBe('Premium');
    expect(result.current.requireCapability('noticias.crear')).toBe(true);
    expect(result.current.hasCapability('convocatorias.lanzar')).toBe(true);
    expect(result.current.snapshot).toBe(result.current.context);
  });

  it('con el guard encendido consulta la sede y expone las capacidades reales', async () => {
    state.strict = true;
    state.fetchCapabilities.mockResolvedValue(snapshot());

    const { result } = renderHook(() => useCapabilities('est-1'), { wrapper });

    await waitFor(() => expect(result.current.context).not.toBeUndefined());
    expect(state.fetchCapabilities).toHaveBeenCalledWith('est-1');
    expect(result.current.requireCapability('eventos.gestionar')).toBe(true);
    expect(result.current.requireCapability('noticias.crear')).toBe(false);
    expect(result.current.capabilities).toEqual(['eventos.gestionar']);
  });

  it('sin sede no inventa capacidades globales', () => {
    state.strict = true;
    const { result } = renderHook(() => useCapabilities(null), { wrapper });

    expect(state.fetchCapabilities).not.toHaveBeenCalled();
    expect(result.current.context).toBeUndefined();
    expect(result.current.capabilities).toEqual([]);
    expect(result.current.requireCapability('eventos.gestionar')).toBe(false);
  });

  it('deshabilitado no consulta aunque haya sede', () => {
    state.strict = true;
    const { result } = renderHook(() => useCapabilities('est-1', false), { wrapper });

    expect(state.fetchCapabilities).not.toHaveBeenCalled();
    expect(result.current.context).toBeUndefined();
  });
});

describe('capabilitiesFixture', () => {
  it('sin sede no hay plan', () => {
    expect(capabilitiesFixture()).toBeUndefined();
  });

  it('reproduce el plan Premium del seed con sus tres capacidades', () => {
    const fixture = capabilitiesFixture('est-1');
    expect(fixture?.plan).toEqual({ id: 'premium', name: 'Premium' });
    expect(fixture?.capabilities).toEqual([
      'eventos.gestionar',
      'noticias.crear',
      'convocatorias.lanzar',
    ]);
    expect(fixture?.establishmentId).toBe('est-1');
  });
});
