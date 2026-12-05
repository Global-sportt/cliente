/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { useOwnerCourts } = vi.hoisted(() => ({ useOwnerCourts: vi.fn() }));
const { fetchEstablishment } = vi.hoisted(() => ({ fetchEstablishment: vi.fn() }));

vi.mock('./useOwnerCourts', () => ({ useOwnerCourts }));
vi.mock('../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/establishments')>();
  return { ...actual, fetchEstablishment };
});

import { selectEstablishment } from './activeVenue';
import { useVenueContext } from './useVenueContext';

const owner = {
  venues: [
    { id: 'e1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['owner'] },
    { id: 'e2', name: 'Sede Sur', slug: 'sur', status: 'active', groups: ['owner'] },
  ],
  pendingEstablishments: false,
};

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useVenueContext', () => {
  beforeEach(() => {
    useOwnerCourts.mockReset();
    fetchEstablishment.mockReset();
    useOwnerCourts.mockReturnValue(owner);
    fetchEstablishment.mockImplementation((id: string) =>
      Promise.resolve({
        id,
        name: id,
        slug: id,
        timezone: 'America/Bogota',
        currency: 'COP',
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
    );
  });

  it('toma la primera sede y resuelve su fecha local', async () => {
    selectEstablishment('sede-inexistente');

    const { result } = renderHook(() => useVenueContext(), { wrapper });

    await waitFor(() => expect(result.current.timeZone).toBe('America/Bogota'));

    expect(result.current.establishmentId).toBe('e1');
    expect(result.current.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(fetchEstablishment).toHaveBeenCalledWith('e1');
  });

  it('respeta la sede elegida en el selector', async () => {
    selectEstablishment('e2');

    const { result } = renderHook(() => useVenueContext(), { wrapper });

    await waitFor(() => expect(result.current.establishmentId).toBe('e2'));
    expect(fetchEstablishment).toHaveBeenCalledWith('e2');
  });

  it('sin sedes no consulta el detalle', () => {
    useOwnerCourts.mockReturnValue({
      venues: [],
      pendingEstablishments: true,
    });

    const { result } = renderHook(() => useVenueContext(), { wrapper });

    expect(result.current.establishmentId).toBeNull();
    expect(result.current.today).toBeNull();
    expect(fetchEstablishment).not.toHaveBeenCalled();
  });
});
