/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';

const api = vi.hoisted(() => ({
  fetchEstablishment: vi.fn(),
  fetchTenantBookings: vi.fn(),
  fetchCustomers: vi.fn(),
  fetchMemberships: vi.fn(),
  fetchDayCloses: vi.fn(),
  owner: {} as Record<string, unknown>,
  picked: null as string | null,
}));

vi.mock('./useOwnerCourts', () => ({ useOwnerCourts: () => api.owner }));
vi.mock('./activeVenue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./activeVenue')>()),
  useActiveEstablishmentId: () => api.picked,
}));

vi.mock('../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/establishments')>();
  return { ...actual, fetchEstablishment: api.fetchEstablishment };
});

vi.mock('../api/venue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/venue')>();
  return {
    ...actual,
    fetchTenantBookings: api.fetchTenantBookings,
    fetchCustomers: api.fetchCustomers,
    fetchMemberships: api.fetchMemberships,
    fetchDayCloses: api.fetchDayCloses,
  };
});

import { useVenueData } from './useVenueData';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const courts = [
  { id: 'c1', establishmentId: 'e1', name: 'Cancha 1', status: 'active', image: '', sport: 'padel' },
  { id: 'c2', establishmentId: 'e2', name: 'Cancha 2', status: 'active', image: '', sport: 'futbol' },
];

const owner = {
  venues: [
    { id: 'e1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['owner'] },
    { id: 'e2', name: 'Sede Sur', slug: 'sur', status: 'active', groups: ['staff'] },
  ],
  spacesStatusByVenue: { e1: 'ready', e2: 'ready' },
  courts,
  courtCount: courts.length,
  canManage: true,
  owner: true,
  staff: true,
  venue: { id: 'e1', name: 'Sede Norte' },
  pendingEstablishments: false,
  establishmentsError: false,
  establishmentsStatus: null,
};

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useVenueData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.picked = null;
    api.owner = { ...owner };
    api.fetchEstablishment.mockImplementation((id: string) =>
      Promise.resolve({ id, name: id, timezone: 'America/Bogota', currency: 'COP' }),
    );
    api.fetchTenantBookings.mockResolvedValue([]);
    api.fetchCustomers.mockResolvedValue([]);
    api.fetchMemberships.mockResolvedValue([]);
    api.fetchDayCloses.mockResolvedValue([]);
  });

  it('toma la primera sede, resuelve su zona horaria y consulta el mes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 02:00 UTC del 1 de marzo todavía es el 28 de febrero en Bogotá (UTC-5).
    vi.setSystemTime(new Date('2026-03-01T02:00:00Z'));

    const { result } = renderHook(() => useVenueData(), { wrapper });

    await waitFor(() => expect(result.current.timeZone).toBe('America/Bogota'));

    expect(result.current.establishmentId).toBe('e1');
    expect(result.current.currency).toBe('COP');
    expect(result.current.today).toBe('2026-02-28');
    expect(result.current.courts.map((court) => court.id)).toEqual(['c1']);
    expect(result.current.courtCount).toBe(1);

    await waitFor(() =>
      expect(api.fetchTenantBookings).toHaveBeenCalledWith('e1', {}, undefined),
    );
    expect(api.fetchCustomers).toHaveBeenCalledWith('e1', 100);
    expect(api.fetchMemberships).toHaveBeenCalledWith('e1');

    await waitFor(() =>
      expect(api.fetchDayCloses).toHaveBeenCalledWith('e1', '2026-02-01', '2026-02-28'),
    );
  });

  it('respeta la sede elegida si pertenece al usuario', async () => {
    api.picked = 'e2';

    const { result } = renderHook(() => useVenueData(), { wrapper });

    expect(result.current.establishmentId).toBe('e2');
    expect(result.current.courts.map((court) => court.id)).toEqual(['c2']);
    expect(api.fetchEstablishment).toHaveBeenCalledWith('e2');
  });

  it('si la sede elegida no existe cae a la primera', () => {
    api.picked = 'desconocida';

    const { result } = renderHook(() => useVenueData(), { wrapper });

    expect(result.current.establishmentId).toBe('e1');
  });

  it('sin sedes no dispara consultas', () => {
    api.owner = { ...owner, venues: [], courts: [], venue: null };

    const { result } = renderHook(() => useVenueData(), { wrapper });

    expect(result.current.establishmentId).toBeNull();
    expect(result.current.timeZone).toBeNull();
    expect(result.current.today).toBeNull();
    expect(result.current.courts).toEqual([]);
    expect(result.current.currency).toBeNull();
    expect(api.fetchEstablishment).not.toHaveBeenCalled();
    expect(api.fetchTenantBookings).not.toHaveBeenCalled();
    expect(api.fetchCustomers).not.toHaveBeenCalled();
    expect(api.fetchMemberships).not.toHaveBeenCalled();
    expect(api.fetchDayCloses).not.toHaveBeenCalled();
  });

  it('un 403 en cierres no se reintenta', async () => {
    api.fetchDayCloses.mockRejectedValue(
      new ApiError(403, { status: 403, code: 'FORBIDDEN', message: 'sin permiso' }),
    );

    const { result } = renderHook(() => useVenueData(), { wrapper });

    await waitFor(() => expect(result.current.dayCloses.isError).toBe(true));
    expect(api.fetchDayCloses).toHaveBeenCalledTimes(1);
  });
});
