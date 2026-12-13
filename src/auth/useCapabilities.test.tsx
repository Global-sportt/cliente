/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useCapabilities } from './useCapabilities';
import { capabilitiesFixture } from './capabilitiesFixture';

const auth = vi.hoisted(() => ({ status: 'authenticated' as string }));
const guard = vi.hoisted(() => ({ strict: false }));
const fetchCapabilities = vi.hoisted(() => vi.fn());

vi.mock('./AuthProvider', () => ({ useAuth: () => ({ status: auth.status }) }));
vi.mock('./guardMode', () => ({
  get authzGuardEnabled() {
    return guard.strict;
  },
}));
vi.mock('../api/capabilities', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/capabilities')>();
  return { ...actual, fetchCapabilities };
});
vi.mock('../api/client', () => ({
  shouldRetry: () => false,
}));

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

afterEach(cleanup);

beforeEach(() => {
  auth.status = 'authenticated';
  guard.strict = false;
  fetchCapabilities.mockReset();
});

describe('useCapabilities', () => {
  it('sin sede no inventa plan ni capacidades', () => {
    const { result } = renderHook(() => useCapabilities(undefined), {
      wrapper: wrapper(),
    });

    expect(result.current.context).toBeNull();
    expect(result.current.snapshot).toBeNull();
    expect(result.current.capabilities).toEqual([]);
    expect(result.current.hasCapability('eventos.gestionar')).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });

  it('con el guard apagado usa la fixture y expone ambos predicados', () => {
    const { result } = renderHook(() => useCapabilities('est-1'), {
      wrapper: wrapper(),
    });

    expect(result.current.context?.plan).toEqual({ id: 'premium', name: 'Premium' });
    expect(result.current.hasCapability('noticias.crear')).toBe(true);
    // `requireCapability` es el mismo predicado: no hay dos verdades.
    expect(result.current.requireCapability('noticias.crear')).toBe(true);
    expect(result.current.requireCapability('eventos.gestionar')).toBe(true);
    expect(fetchCapabilities).not.toHaveBeenCalled();
  });

  it('con el guard apagado y `enabled=false` no publica capacidades', () => {
    const { result } = renderHook(() => useCapabilities('est-1', false), {
      wrapper: wrapper(),
    });

    expect(result.current.context).toBeNull();
    expect(result.current.requireCapability('eventos.gestionar')).toBe(false);
  });

  it('con `strict` consulta la API y normaliza el contexto', async () => {
    guard.strict = true;
    fetchCapabilities.mockResolvedValue({
      establishmentId: 'est-1',
      plan: { id: 'basic', name: 'Básico' },
      permissions: { 'establishment:read': 'establishment' },
      capabilities: ['eventos.gestionar'],
    });

    const { result } = renderHook(() => useCapabilities('est-1'), {
      wrapper: wrapper(),
    });

    await vi.waitFor(() =>
      expect(result.current.hasCapability('eventos.gestionar')).toBe(true),
    );
    expect(fetchCapabilities).toHaveBeenCalledWith('est-1');
    expect(result.current.hasCapability('noticias.crear')).toBe(false);
    expect(result.current.context?.permissions).toEqual({
      'establishment:read': 'establishment',
    });
  });

  it('con `strict` y sesión anónima no consulta', () => {
    guard.strict = true;
    auth.status = 'anonymous';

    const { result } = renderHook(() => useCapabilities('est-1'), {
      wrapper: wrapper(),
    });

    expect(fetchCapabilities).not.toHaveBeenCalled();
    expect(result.current.context).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });
});

describe('capabilitiesFixture', () => {
  it('devuelve null sin sede y el plan Premium con las tres capacidades', () => {
    expect(capabilitiesFixture()).toBeNull();

    const fixture = capabilitiesFixture('est-9');
    expect(fixture?.establishmentId).toBe('est-9');
    expect(fixture?.permissions).toEqual({});
    expect(fixture?.capabilities).toEqual([
      'eventos.gestionar',
      'noticias.crear',
      'convocatorias.lanzar',
    ]);
  });
});
