/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../api/venue';
import { ApiError } from '../api/client';
import { monthPrefixShift } from './ownerMetrics';
import { dateInTimeZone } from './venueTime';

const { useOwnerCourts } = vi.hoisted(() => ({ useOwnerCourts: vi.fn() }));
const { fetchEstablishment } = vi.hoisted(() => ({ fetchEstablishment: vi.fn() }));
const { fetchTenantBookings } = vi.hoisted(() => ({ fetchTenantBookings: vi.fn() }));
const { listPromotions, listDiscountCodes } = vi.hoisted(() => ({
  listPromotions: vi.fn(),
  listDiscountCodes: vi.fn(),
}));

vi.mock('./useOwnerCourts', () => ({ useOwnerCourts }));
vi.mock('../api/discounts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/discounts')>();
  return { ...actual, listPromotions, listDiscountCodes };
});
vi.mock('../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/establishments')>();
  return { ...actual, fetchEstablishment };
});
vi.mock('../api/venue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/venue')>();
  return { ...actual, fetchTenantBookings };
});

import type { DiscountCode, Promotion } from '../api/discounts';
import { useOwnerDashboard } from './useOwnerDashboard';

const MONTH = dateInTimeZone('America/Bogota').slice(0, 7);
const PREVIOUS = monthPrefixShift(MONTH, -1);

function booking(patch: Partial<Booking>): Booking {
  return {
    id: 'b',
    publicCode: 'GS-001',
    establishmentId: 'e1',
    spaceId: 'c1',
    playerId: 'p1',
    createdByUserId: 'u1',
    startsAt: `${MONTH}-10T15:00:00.000Z`,
    endsAt: `${MONTH}-10T16:00:00.000Z`,
    status: 'confirmed',
    paymentMethod: 'card',
    totalMinor: '100000',
    currency: 'COP',
    expiresAt: null,
    createdAt: `${MONTH}-01T10:00:00.000Z`,
    updatedAt: `${MONTH}-01T10:00:00.000Z`,
    ...patch,
  };
}

const owner = {
  venues: [
    { id: 'e1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['owner'] },
    { id: 'e2', name: 'Sede Sur', slug: 'sur', status: 'active', groups: ['owner'] },
  ],
  courts: [
    { id: 'c1', establishmentId: 'e1', name: 'Cancha 1', status: 'active', image: '', sport: 'futbol' },
    { id: 'c2', establishmentId: 'e2', name: 'Cancha 2', status: 'active', image: '', sport: 'tenis' },
  ],
  courtsStatus: 'ready',
  pendingEstablishments: false,
  establishmentsError: false,
  canManage: true,
  owner: true,
  staff: false,
  venue: null,
  courtCount: 2,
  establishmentsStatus: null,
};

function detail(id: string, currency = 'COP') {
  return {
    id,
    name: id,
    slug: id,
    timezone: 'America/Bogota',
    currency,
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function promotion(patch: Partial<Promotion> = {}): Promotion {
  return {
    id: 'p',
    establishmentId: 'e1',
    name: 'Noche de fútbol',
    description: null,
    active: true,
    startsAt: null,
    endsAt: null,
    space: null,
    discountCode: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...patch,
  };
}

function discountCode(patch: Partial<DiscountCode> = {}): DiscountCode {
  return {
    id: 'dc',
    establishmentId: 'e1',
    code: 'VERANO10',
    percentage: 10,
    validFrom: '2026-12-01T05:00:00.000Z',
    validUntil: '2026-12-31T04:59:59.999Z',
    active: true,
    usedAt: null,
    usedByBookingId: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...patch,
  };
}

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useOwnerDashboard', () => {
  beforeEach(() => {
    useOwnerCourts.mockReset();
    fetchEstablishment.mockReset();
    fetchTenantBookings.mockReset();
    listPromotions.mockReset();
    listDiscountCodes.mockReset();
    listPromotions.mockResolvedValue([]);
    listDiscountCodes.mockResolvedValue([]);
    useOwnerCourts.mockReturnValue(owner);
  });

  it('agrega reservas e ingresos de todas las sedes', async () => {
    fetchEstablishment.mockImplementation((id: string) => Promise.resolve(detail(id)));
    fetchTenantBookings.mockImplementation((id: string) =>
      Promise.resolve(
        id === 'e1'
          ? [
              booking({ id: 'a' }),
              booking({ id: 'b', totalMinor: '50000', status: 'cancelled' }),
              booking({
                id: 'prev',
                startsAt: `${PREVIOUS}-10T15:00:00.000Z`,
                totalMinor: '200000',
              }),
            ]
          : [booking({ id: 'c', establishmentId: 'e2', spaceId: 'c2', totalMinor: '250000' })],
      ),
    );

    const { result } = renderHook(() => useOwnerDashboard(), { wrapper });

    await waitFor(() => expect(result.current.totals.state).toBe('ready'));

    expect(result.current.totals.reservations).toBe(3);
    expect(result.current.totals.income).toEqual({ COP: 350000n });
    expect(result.current.totals.currency).toBe('COP');
    expect(result.current.totals.mixedCurrency).toBe(false);
    // (3 - 1) / 1 = +200%
    expect(result.current.totals.reservationTrend).toBe(200);
    // (350.000 - 200.000) / 200.000 = +75%
    expect(result.current.totals.incomeTrend).toBe(75);

    expect(result.current.venues.map((venue) => venue.reservations)).toEqual([2, 1]);
    expect(result.current.venues.map((venue) => venue.courts)).toEqual([1, 1]);
    expect(result.current.activityState).toBe('ready');
    expect(result.current.activity).toHaveLength(4);
  });

  it('si una sede falla no publica totales parciales', async () => {
    fetchEstablishment.mockImplementation((id: string) => Promise.resolve(detail(id)));
    fetchTenantBookings.mockImplementation((id: string) =>
      id === 'e1'
        ? Promise.resolve([booking({ id: 'a' })])
        : Promise.reject(
            new ApiError(403, {
              status: 403,
              code: 'TENANT_FORBIDDEN',
              message: 'Sin acceso a la sede',
            }),
          ),
    );

    const { result } = renderHook(() => useOwnerDashboard(), { wrapper });

    await waitFor(() => expect(result.current.totals.state).toBe('error'));

    expect(result.current.totals.reservations).toBeNull();
    expect(result.current.totals.income).toBeNull();
    expect(result.current.venues[1].failed).toBe(true);
    expect(result.current.activityState).toBe('error');
    // La sede que sí respondió conserva su actividad.
    expect(result.current.activity).toHaveLength(1);
  });

  it('mientras una sede carga los totales quedan pendientes', async () => {
    fetchEstablishment.mockImplementation((id: string) => Promise.resolve(detail(id)));
    fetchTenantBookings.mockImplementation((id: string) =>
      id === 'e1' ? Promise.resolve([booking({ id: 'a' })]) : new Promise(() => {}),
    );

    const { result } = renderHook(() => useOwnerDashboard(), { wrapper });

    await waitFor(() => expect(result.current.activity).toHaveLength(1));
    expect(result.current.totals.state).toBe('loading');
    expect(result.current.totals.reservations).toBeNull();
    expect(result.current.activityState).toBe('loading');
  });

  it('con monedas distintas no inventa un ingreso único ni tendencia', async () => {
    fetchEstablishment.mockImplementation((id: string) =>
      Promise.resolve(detail(id, id === 'e1' ? 'COP' : 'USD')),
    );
    fetchTenantBookings.mockImplementation((id: string) =>
      Promise.resolve(
        id === 'e1'
          ? [booking({ id: 'a', totalMinor: '100000' })]
          : [
              booking({
                id: 'b',
                establishmentId: 'e2',
                spaceId: 'c2',
                totalMinor: '5000',
                currency: 'USD',
              }),
            ],
      ),
    );

    const { result } = renderHook(() => useOwnerDashboard(), { wrapper });

    await waitFor(() => expect(result.current.totals.state).toBe('ready'));

    expect(result.current.totals.mixedCurrency).toBe(true);
    expect(result.current.totals.currency).toBeNull();
    expect(result.current.totals.income).toEqual({ COP: 100000n, USD: 5000n });
    expect(result.current.totals.incomeTrend).toBeNull();
  });

  it('cuenta promociones vigentes y códigos desde la API de descuentos', async () => {
    fetchEstablishment.mockImplementation((id: string) => Promise.resolve(detail(id)));
    fetchTenantBookings.mockResolvedValue([]);
    listPromotions.mockImplementation((id: string) =>
      id === 'e1'
        ? [
            promotion({ id: 'vigente', createdAt: '2026-12-02T10:00:00.000Z' }),
            promotion({ id: 'apagada', active: false }),
            promotion({ id: 'vencida', endsAt: '2020-01-01T00:00:00.000Z' }),
          ]
        : [promotion({ id: 'otra-sede', establishmentId: 'e2' })],
    );
    listDiscountCodes.mockImplementation((id: string) =>
      Promise.resolve([discountCode({ id: `dc-${id}`, establishmentId: id })]),
    );

    const { result } = renderHook(() => useOwnerDashboard(), { wrapper });

    await waitFor(() => expect(result.current.promotions.state).toBe('ready'));

    // Solo la promoción activa y dentro de vigencia, de todas las sedes.
    expect(result.current.promotions.active).toBe(2);
    expect(result.current.promotions.codes).toBe(2);
    expect(result.current.promotions.feed.map((item) => item.id)).toEqual([
      'vigente',
      'otra-sede',
    ]);
    expect(result.current.promotions.feed[0]).toEqual(
      expect.objectContaining({
        venueName: 'Sede Norte',
        timeZone: 'America/Bogota',
      }),
    );
  });

  it('si la API de descuentos falla, el inicio no inventa cifras', async () => {
    fetchEstablishment.mockImplementation((id: string) => Promise.resolve(detail(id)));
    fetchTenantBookings.mockResolvedValue([]);
    listPromotions.mockImplementation((id: string) =>
      id === 'e1'
        ? Promise.resolve([promotion({ id: 'vigente' })])
        : Promise.reject(
            new ApiError(403, {
              status: 403,
              code: 'TENANT_FORBIDDEN',
              message: 'Sin acceso a la sede',
            }),
          ),
    );

    const { result } = renderHook(() => useOwnerDashboard(), { wrapper });

    await waitFor(() => expect(result.current.promotions.state).toBe('error'));

    expect(result.current.promotions.active).toBeNull();
    expect(result.current.promotions.codes).toBeNull();
    expect(result.current.promotions.feed).toEqual([]);
  });

  it('sin sedes no consulta reservas', () => {
    useOwnerCourts.mockReturnValue({
      ...owner,
      venues: [],
      courts: [],
      courtsStatus: 'ready',
    });

    const { result } = renderHook(() => useOwnerDashboard(), { wrapper });

    expect(result.current.hasVenues).toBe(false);
    expect(result.current.venues).toEqual([]);
    expect(fetchTenantBookings).not.toHaveBeenCalled();
    expect(result.current.totals.state).toBe('ready');
  });
});
