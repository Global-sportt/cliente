/** @vitest-environment jsdom */
import {
  owner,
  serveApi,
  sessionPayload,
  makeForbiddenError,
  makeHttp200CsrfToken,
  makeHttp200SessionPayload,
  makeUnauthenticatedError,
  makeHttp200Response,
  makeUnauthenticatedError2,
  makeNetworkError,
  makeTimeoutError,
} from './mocks/useVenueData.transport.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, shouldRetry } from '../../src/api/client';
import { installTransport } from '../api/mocks/testTransport.mock';

vi.mock('../../src/dashboard/useOwnerCourts', () => ({ useOwnerCourts: () => owner }));
vi.mock('../../src/dashboard/activeVenue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/dashboard/activeVenue')>()),
  useActiveEstablishmentId: () => null,
}));

import { useVenueData } from '../../src/dashboard/useVenueData';

/**
 * Respuestas mínimas de la API. El punto de esta suite es que las consultas
 * atraviesen el cliente HTTP compartido (sesión, normalización de errores,
 * política de reintentos) en vez de un mock de los módulos `api/*`.
 */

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
        ? makeForbiddenError()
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
      if (url === '/auth/csrf') return makeHttp200CsrfToken();
      if (url === '/auth/refresh') return makeHttp200SessionPayload();
      if (url.endsWith('/day-closes')) {
        closesAttempts += 1;
        if (closesAttempts === 1) {
          return makeUnauthenticatedError();
        }
        // El segundo intento solo pasa si la consulta lleva el token renovado.
        const authorization = config.headers.get('Authorization');
        return authorization === `Bearer ${sessionPayload.accessToken}`
          ? makeHttp200Response()
          : makeUnauthenticatedError2();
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
        return makeNetworkError();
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
      config.url?.endsWith('/day-closes') ? makeTimeoutError() : serveApi(config),
    );

    const { result } = renderHook(() => useVenueData(), { wrapper });

    await waitFor(() => expect(result.current.dayCloses.isError).toBe(true));

    expect((result.current.dayCloses.error as ApiError).message).toMatch(/tardó demasiado/i);
  });
});
