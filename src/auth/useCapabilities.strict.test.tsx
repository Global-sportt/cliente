/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor, act } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from '../api/testTransport';

const auth = vi.hoisted(() => ({ status: 'authenticated' as 'authenticated' | 'anonymous' }));

vi.mock('./guardMode', () => ({ AUTHZ_GUARD_MODE: 'strict', authzGuardEnabled: true }));
vi.mock('./AuthProvider', () => ({ useAuth: () => ({ status: auth.status }) }));

import { useCapabilities } from './useCapabilities';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const snapshot = {
  establishmentId: 'e1',
  plan: { id: 'basic', name: 'Básico' },
  permissions: {},
  capabilities: ['eventos.gestionar'],
};

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  auth.status = 'authenticated';
  transport = installTransport(() => ({ status: 200, data: snapshot }));
});

afterEach(() => {
  transport.restore();
  cleanup();
});

describe('useCapabilities con guard estricto', () => {
  it('lee las capacidades de la API y evalúa hasCapability', async () => {
    const { result } = renderHook(() => useCapabilities('e1'), { wrapper });

    await waitFor(() => expect(result.current.snapshot).toEqual(snapshot));

    expect(result.current.capabilities.includes('eventos.gestionar')).toBe(true);
    expect(result.current.hasCapability('eventos.gestionar')).toBe(true);
    expect(result.current.hasCapability('noticias.crear')).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.unverified).toBe(false);
    expect(transport.requests[0].url).toBe('/establishments/e1/capabilities');
  });

  it('sin sede no consulta y no inventa capacidades', () => {
    const { result } = renderHook(() => useCapabilities(undefined), { wrapper });

    expect(result.current.snapshot).toBeNull();
    expect(result.current.capabilities.length).toBe(0);
    expect(result.current.isLoading).toBe(false);
    expect(transport.requests).toHaveLength(0);
  });

  it('con enabled=false no consulta aunque haya sede', () => {
    const { result } = renderHook(() => useCapabilities('e1', false), { wrapper });

    expect(result.current.snapshot).toBeNull();
    expect(transport.requests).toHaveLength(0);
  });

  it('sin sesión no consulta', () => {
    auth.status = 'anonymous';
    const { result } = renderHook(() => useCapabilities('e1'), { wrapper });

    expect(result.current.snapshot).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(transport.requests).toHaveLength(0);
  });

  it('expone el error de la API sin inventar capacidades', async () => {
    transport.setHandler(() => ({ status: 403, data: { code: 'FORBIDDEN' } }));

    const { result } = renderHook(() => useCapabilities('e1'), { wrapper });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.snapshot).toBeNull();
    expect(result.current.unverified).toBe(true);
  });

  it('un 404 del endpoint deja el plan sin publicar (contractMissing)', async () => {
    transport.setHandler(() => ({ status: 404, data: { code: 'NOT_FOUND' } }));

    const { result } = renderHook(() => useCapabilities('e1'), { wrapper });

    await waitFor(() => expect(result.current.unverified).toBe(true));
    expect(result.current.contractMissing).toBe(true);
    expect(result.current.snapshot).toBeNull();
  });

  it('un 5xx marca el plan sin verificar y no lo confunde con ausencia del contrato', async () => {
    let calls = 0;
    transport.setHandler(() => {
      calls += 1;
      return { status: 500, data: { code: 'INTERNAL' } };
    });

    const { result } = renderHook(() => useCapabilities('e1'), { wrapper });

    // El cliente reintenta el 5xx antes de rendirse: el error llega tarde.
    await waitFor(() => expect(result.current.unverified).toBe(true), { timeout: 5000 });
    expect(result.current.contractMissing).toBe(false);
    expect(result.current.snapshot).toBeNull();
    expect(calls).toBeGreaterThanOrEqual(1);
  });

  it('un refetch fallido no concede el plan desde la caché y mantiene el reintento', async () => {
    const { result } = renderHook(() => useCapabilities('e1'), { wrapper });
    await waitFor(() => expect(result.current.snapshot).toEqual(snapshot));
    expect(result.current.hasCapability('eventos.gestionar')).toBe(true);

    // La respuesta buena queda en la caché de React Query; la API pasa a
    // rechazar la relectura del plan.
    transport.setHandler(() => ({ status: 403, data: { code: 'FORBIDDEN' } }));
    await act(async () => {
      await result.current.refetch();
    });

    await waitFor(() => expect(result.current.unverified).toBe(true));
    expect(result.current.error).not.toBeNull();
    expect(result.current.snapshot).toBeNull();
    expect(result.current.hasCapability('eventos.gestionar')).toBe(false);

    transport.setHandler(() => ({ status: 200, data: snapshot }));
    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => expect(result.current.snapshot).toEqual(snapshot));
    expect(result.current.unverified).toBe(false);
  });
});
