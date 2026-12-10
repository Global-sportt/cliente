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
vi.mock('./activeVenue', () => ({
  useActiveEstablishmentId: () => null,
  selectEstablishment: vi.fn(),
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
});
