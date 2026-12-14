/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, shouldRetry } from '../api/client';
import { installTransport, type TransportHandler } from '../api/testTransport';

const owner = {
  venues: [
    { id: 'e1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['owner'] },
  ],
  spacesStatusByVenue: { e1: 'ready' },
  courts: [],
  courtCount: 0,
};

vi.mock('./useOwnerCourts', () => ({ useOwnerCourts: () => owner }));
vi.mock('./activeVenue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./activeVenue')>()),
  useActiveEstablishmentId: () => null,
}));

import { useVenueData } from './useVenueData';

/**
 * Respuestas mínimas de la API. El punto de esta suite es que las consultas
 * atraviesen el cliente HTTP compartido (sesión, normalización de errores,
 * política de reintentos) en vez de un mock de los módulos `api/*`.
 */
const serveApi: TransportHandler = (config) => {
  const url = config.url ?? '';
  if (url.endsWith('/bookings')) {
    return { status: 200, data: { items: [], nextCursor: null, hasMore: false } };
  }
  if (url.endsWith('/day-closes')) return { status: 200, data: [] };
  if (url.endsWith('/customers') || url.endsWith('/memberships')) {
    return { status: 200, data: [] };
  }
  if (url.endsWith('/establishments/e1')) {
    return {
      status: 200,
      data: { id: 'e1', name: 'Sede Norte', timezone: 'America/Bogota', currency: 'COP' },
    };
  }
  return { status: 200, data: null };
};

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  transport = installTransport(serveApi);
});

afterEach(() => {
  cleanup();
  transport.restore();
});

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: shouldRetry, retryDelay: 0 } },
  });
  return createElement(QueryClientProvider, { client }, children);
}

const sessionPayload = {
  accessToken: 'token-de-prueba',
  tokenType: 'Bearer' as const,
  expiresIn: 3600,
  accessTokenExpiresAt: '2026-12-10T07:00:00.000Z',
  user: {
    id: 'user-1',
    email: 'ana@mock.test',
    status: 'active',
    emailVerified: true,
    displayName: 'Ana',
    avatarUrl: null,
    locale: 'es-CO',
    createdAt: new Date(0).toISOString(),
  },
};

describe('useVenueData con el cliente real', () => {
  it('consulta la API a través del transporte compartido', async () => {
    const { result } = renderHook(() => useVenueData(), { wrapper });

    await waitFor(() => expect(result.current.timeZone).toBe('America/Bogota'));
    await waitFor(() => expect(result.current.dayCloses.isSuccess).toBe(true));

    const urls = transport.requests.map((request) => request.url);
    expect(urls).toContain('/establishments/e1');
    expect(urls.some((url) => url?.endsWith('/day-closes'))).toBe(true);
    expect(urls.some((url) => url?.endsWith('/customers'))).toBe(true);
    expect(urls.some((url) => url?.endsWith('/memberships'))).toBe(true);
  });

  it('un 403 en cierres no se reintenta', async () => {
    transport.setHandler((config) =>
      config.url?.endsWith('/day-closes')
        ? { status: 403, data: { status: 403, code: 'FORBIDDEN', message: 'sin permiso' } }
        : serveApi(config),
    );

    const { result } = renderHook(() => useVenueData(), { wrapper });

    await waitFor(() => expect(result.current.dayCloses.isError).toBe(true));

    const closesCalls = transport.requests.filter((request) =>
      request.url?.endsWith('/day-closes'),
    );
    expect(closesCalls).toHaveLength(1);
    const error = result.current.dayCloses.error;
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(403);
  });

  it('un 401 renueva la sesión y reintenta la consulta', async () => {
    let closesAttempts = 0;
    transport.setHandler((config) => {
      const url = config.url ?? '';
      if (url === '/auth/csrf') return { status: 200, data: { csrfToken: 'csrf-1' } };
      if (url === '/auth/refresh') return { status: 200, data: sessionPayload };
      if (url.endsWith('/day-closes')) {
        closesAttempts += 1;
        if (closesAttempts === 1) {
          return { status: 401, data: { status: 401, code: 'UNAUTHENTICATED', message: 'vencida' } };
        }
        // El segundo intento solo pasa si la consulta lleva el token renovado.
        const authorization = config.headers.get('Authorization');
        return authorization === `Bearer ${sessionPayload.accessToken}`
          ? { status: 200, data: [] }
          : { status: 401, data: { status: 401, code: 'UNAUTHENTICATED', message: 'sin token' } };
      }
      return serveApi(config);
    });

    const { result } = renderHook(() => useVenueData(), { wrapper });

    await waitFor(() => expect(result.current.dayCloses.isSuccess).toBe(true));

    expect(closesAttempts).toBe(2);
    expect(transport.requests.some((request) => request.url === '/auth/refresh')).toBe(true);
  });

  it('un fallo de red se normaliza y se reintenta una vez', async () => {
    let attempts = 0;
    transport.setHandler((config) => {
      if (config.url?.endsWith('/day-closes')) {
        attempts += 1;
        return { error: 'network' };
      }
      return serveApi(config);
    });

    const { result } = renderHook(() => useVenueData(), { wrapper });

    await waitFor(() => expect(result.current.dayCloses.isError).toBe(true));

    const error = result.current.dayCloses.error;
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(0);
    expect((error as ApiError).message).toMatch(/conectar/i);
    expect(attempts).toBe(2);
  });

  it('un timeout se reporta como tal', async () => {
    transport.setHandler((config) =>
      config.url?.endsWith('/day-closes') ? { error: 'timeout' } : serveApi(config),
    );

    const { result } = renderHook(() => useVenueData(), { wrapper });

    await waitFor(() => expect(result.current.dayCloses.isError).toBe(true));

    expect((result.current.dayCloses.error as ApiError).message).toMatch(/tardó demasiado/i);
  });
});
