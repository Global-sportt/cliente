/** @vitest-environment jsdom */
import { sampleData, owner, mockCreatedAt, makeUseOwnerCourtsResponse } from './mocks/useVenueContext.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { useOwnerCourts } = vi.hoisted(() => ({ useOwnerCourts: vi.fn() }));
const { fetchEstablishment } = vi.hoisted(() => ({ fetchEstablishment: vi.fn() }));

vi.mock('../../src/dashboard/useOwnerCourts', () => ({ useOwnerCourts }));
vi.mock('../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/establishments')>();
  return { ...actual, fetchEstablishment };
});

import { selectEstablishment } from '../../src/dashboard/activeVenue';
import { useVenueContext } from '../../src/dashboard/useVenueContext';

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
        timezone: sampleData.timezone,
        currency: sampleData.currency,
        status: sampleData.status,
        createdAt: mockCreatedAt,
      }),
    );
  });

  it('toma la primera sede y resuelve su fecha local', async () => {
    selectEstablishment(sampleData.sedeInexistente);

    const { result } = renderHook(() => useVenueContext(), { wrapper });

    await waitFor(() => expect(result.current.timeZone).toBe('America/Bogota'));

    expect(result.current.establishmentId).toBe('e1');
    expect(result.current.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(fetchEstablishment).toHaveBeenCalledWith('e1');
  });

  it('respeta la sede elegida en el selector', async () => {
    selectEstablishment(sampleData.e2Id);

    const { result } = renderHook(() => useVenueContext(), { wrapper });

    await waitFor(() => expect(result.current.establishmentId).toBe('e2'));
    expect(fetchEstablishment).toHaveBeenCalledWith('e2');
  });

  it('sin sedes no consulta el detalle', () => {
    useOwnerCourts.mockReturnValue(makeUseOwnerCourtsResponse());

    const { result } = renderHook(() => useVenueContext(), { wrapper });

    expect(result.current.establishmentId).toBeNull();
    expect(result.current.today).toBeNull();
    expect(fetchEstablishment).not.toHaveBeenCalled();
  });
});
