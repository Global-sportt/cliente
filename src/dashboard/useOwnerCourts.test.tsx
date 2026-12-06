/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
const { routesPreviewOpen } = vi.hoisted(() => ({ routesPreviewOpen: vi.fn() }));
const { fetchMyEstablishments, fetchSpaces } = vi.hoisted(() => ({
  fetchMyEstablishments: vi.fn(),
  fetchSpaces: vi.fn(),
}));

vi.mock('../auth/AuthProvider', () => ({ useAuth }));
vi.mock('../auth/routePreview', () => ({
  routesPreviewOpen,
  PREVIEW_ESTABLISHMENT_ID: '00000000-0000-4000-8000-000000000002',
}));
vi.mock('../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/establishments')>();
  return { ...actual, fetchMyEstablishments, fetchSpaces };
});

import { useOwnerCourts } from './useOwnerCourts';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useOwnerCourts', () => {
  beforeEach(() => {
    useAuth.mockReset();
    routesPreviewOpen.mockReset();
    fetchMyEstablishments.mockReset();
    fetchSpaces.mockReset();
  });

  it('en vista previa devuelve la sede y la cancha demo sin llamar a la API', () => {
    useAuth.mockReturnValue({ status: 'authenticated' });
    routesPreviewOpen.mockReturnValue(true);

    const { result } = renderHook(() => useOwnerCourts(), { wrapper });

    expect(result.current.canManage).toBe(true);
    expect(result.current.courts).toHaveLength(1);
    expect(result.current.venues[0].name).toBe('Sede (vista previa)');
    expect(fetchMyEstablishments).not.toHaveBeenCalled();
    expect(fetchSpaces).not.toHaveBeenCalled();
  });

  it('sin sesión no consulta sedes ni habilita el panel', () => {
    useAuth.mockReturnValue({ status: 'anonymous' });
    routesPreviewOpen.mockReturnValue(false);

    const { result } = renderHook(() => useOwnerCourts(), { wrapper });

    expect(result.current.canManage).toBe(false);
    expect(result.current.courts).toEqual([]);
    expect(fetchMyEstablishments).not.toHaveBeenCalled();
  });

  it('conserva las canchas de una sede aunque falle otra', async () => {
    useAuth.mockReturnValue({ status: 'authenticated' });
    routesPreviewOpen.mockReturnValue(false);
    fetchMyEstablishments.mockResolvedValue([
      { id: 'est-ok', name: 'Sede OK', slug: 'ok', status: 'active', groups: ['owner'] },
      { id: 'est-bad', name: 'Sede rota', slug: 'rota', status: 'active', groups: ['owner'] },
    ]);
    fetchSpaces.mockImplementation((id: string) =>
      id === 'est-bad'
        ? Promise.reject(
            new ApiError(403, {
              status: 403,
              code: 'FORBIDDEN',
              message: 'Sin acceso',
            }),
          )
        : Promise.resolve([
            {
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
            },
          ]),
    );

    const { result } = renderHook(() => useOwnerCourts(), { wrapper });

    await waitFor(() => expect(result.current.spacesStatusByVenue['est-ok']).toBe('ready'));
    expect(result.current.spacesStatusByVenue['est-bad']).toBe('error');
    expect(result.current.courtsStatus).toBe('error');
    expect(result.current.courts.map((court) => court.establishmentId)).toEqual(['est-ok']);
  });
});
