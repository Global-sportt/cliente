/** @vitest-environment jsdom */
import {
  makeHttp200VENUES,
  makeHttp200Response,
  makeForbiddenError,
  makeNotFoundError,
  makeAuthenticatedUseAuthResponse,
  makeAnonymousUseAuthResponse,
} from './mocks/useOwnerCourts.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from '../api/mocks/testTransport.mock';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
const { routesPreviewOpen } = vi.hoisted(() => ({ routesPreviewOpen: vi.fn() }));

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth }));
vi.mock('../../src/auth/routePreview', () => ({
  routesPreviewOpen,
  PREVIEW_ESTABLISHMENT_ID: initialStateData.PREVIEW_ESTABLISHMENT_ID,
  PREVIEW_COURT_ID: initialStateData.PREVIEW_COURT_ID,
}));

import { useOwnerCourts } from '../../src/dashboard/useOwnerCourts';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useOwnerCourts', () => {
  let transport: ReturnType<typeof installTransport>;

  beforeEach(() => {
    useAuth.mockReset();
    routesPreviewOpen.mockReset();
    transport = installTransport((config) => {
      const url = config.url ?? '';
      if (url.endsWith('/me/establishments')) {
        return makeHttp200VENUES();
      }
      if (url.endsWith('/establishments/est-ok/spaces')) {
        return makeHttp200Response();
      }
      if (url.endsWith('/establishments/est-bad/spaces')) {
        return makeForbiddenError();
      }
      return makeNotFoundError();
    });
  });

  afterEach(() => {
    transport.restore();
  });

  it('en vista previa devuelve la sede y la cancha demo sin llamar a la API', async () => {
    useAuth.mockReturnValue(makeAuthenticatedUseAuthResponse());
    routesPreviewOpen.mockReturnValue(true);

    const { result } = renderHook(() => useOwnerCourts(), { wrapper });

    expect(result.current.canManage).toBe(true);
    expect(result.current.courts).toHaveLength(1);
    expect(result.current.venues[0].name).toBe('Sede (vista previa)');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(transport.requests).toHaveLength(0);
  });

  it('sin sesión no consulta sedes ni habilita el panel', async () => {
    useAuth.mockReturnValue(makeAnonymousUseAuthResponse());
    routesPreviewOpen.mockReturnValue(false);

    const { result } = renderHook(() => useOwnerCourts(), { wrapper });

    expect(result.current.canManage).toBe(false);
    expect(result.current.courts).toEqual([]);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(transport.requests).toHaveLength(0);
  });

  it('conserva las canchas de una sede aunque falle otra', async () => {
    useAuth.mockReturnValue(makeAuthenticatedUseAuthResponse());
    routesPreviewOpen.mockReturnValue(false);

    const { result } = renderHook(() => useOwnerCourts(), { wrapper });

    await waitFor(() => expect(result.current.spacesStatusByVenue['est-ok']).toBe('ready'));
    expect(result.current.spacesStatusByVenue['est-bad']).toBe('error');
    expect(result.current.courtsStatus).toBe('error');
    expect(result.current.courts.map((court) => court.establishmentId)).toEqual(['est-ok']);
  });
});
