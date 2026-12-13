/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from '../api/testTransport';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
const { routesPreviewOpen } = vi.hoisted(() => ({ routesPreviewOpen: vi.fn() }));

vi.mock('../auth/AuthProvider', () => ({ useAuth }));
vi.mock('../auth/routePreview', () => ({
  routesPreviewOpen,
  PREVIEW_ESTABLISHMENT_ID: '00000000-0000-4000-8000-000000000002',
  PREVIEW_COURT_ID: '00000000-0000-4000-8000-000000000010',
}));

import { useOwnerCourts } from './useOwnerCourts';

const VENUES = [
  { id: 'est-ok', name: 'Sede OK', slug: 'ok', status: 'active', groups: ['owner'] },
  { id: 'est-bad', name: 'Sede rota', slug: 'rota', status: 'active', groups: ['owner'] },
];

const SPACE = {
  id: 'court-1',
  name: 'Cancha 1',
  slug: 'cancha-1',
  sport: 'futbol',
  slotMinutes: 60,
  bufferMinutes: 0,
  basePriceMinor: '90000',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  operatingHours: [],
};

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
        return { status: 200, data: VENUES };
      }
      if (url.endsWith('/establishments/est-ok/spaces')) {
        return { status: 200, data: [SPACE] };
      }
      if (url.endsWith('/establishments/est-bad/spaces')) {
        return {
          status: 403,
          data: { status: 403, code: 'FORBIDDEN', message: 'Sin acceso' },
        };
      }
      return { status: 404, data: { status: 404, code: 'NOT_FOUND', message: 'No encontrado' } };
    });
  });

  afterEach(() => {
    transport.restore();
  });

  it('en vista previa devuelve la sede y la cancha demo sin llamar a la API', async () => {
    useAuth.mockReturnValue({ status: 'authenticated' });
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
    useAuth.mockReturnValue({ status: 'anonymous' });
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
    useAuth.mockReturnValue({ status: 'authenticated' });
    routesPreviewOpen.mockReturnValue(false);

    const { result } = renderHook(() => useOwnerCourts(), { wrapper });

    await waitFor(() => expect(result.current.spacesStatusByVenue['est-ok']).toBe('ready'));
    expect(result.current.spacesStatusByVenue['est-bad']).toBe('error');
    expect(result.current.courtsStatus).toBe('error');
    expect(result.current.courts.map((court) => court.establishmentId)).toEqual(['est-ok']);
  });
});
