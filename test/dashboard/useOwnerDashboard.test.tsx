/** @vitest-environment jsdom */
import {
  sampleData,
  owner,
  detail,
  discountCode,
  mockId,
  mockPublicCode,
  mockEstablishmentId,
  mockSpaceId,
  mockPlayerId,
  mockCreatedByUserId,
  makeBooking,
  makeCancelledBooking,
  mockId2,
  makeBooking2,
  makeTenantForbiddenError,
  makeBooking3,
  makeBooking4,
  makeCases,
  makeCases2,
  makeCases3,
  makeUseOwnerCourtsResponse,
} from './mocks/useOwnerDashboard.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../../src/api/venue';
import { ApiError } from '../../src/api/client';
import { monthPrefixShift } from '../../src/dashboard/ownerMetrics';
import { dateInTimeZone } from '../../src/dashboard/venueTime';

const { useOwnerCourts } = vi.hoisted(() => ({ useOwnerCourts: vi.fn() }));
const { fetchEstablishment } = vi.hoisted(() => ({ fetchEstablishment: vi.fn() }));
const { fetchTenantBookings } = vi.hoisted(() => ({ fetchTenantBookings: vi.fn() }));
const { listPromotions, listDiscountCodes } = vi.hoisted(() => ({
  listPromotions: vi.fn(),
  listDiscountCodes: vi.fn(),
}));

vi.mock('../../src/dashboard/useOwnerCourts', () => ({ useOwnerCourts }));
vi.mock('../../src/api/discounts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/discounts')>();
  return { ...actual, listPromotions, listDiscountCodes };
});
vi.mock('../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/establishments')>();
  return { ...actual, fetchEstablishment };
});
vi.mock('../../src/api/venue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/venue')>();
  return { ...actual, fetchTenantBookings };
});

import { useOwnerDashboard } from '../../src/dashboard/useOwnerDashboard';

const MONTH = dateInTimeZone(sampleData.americaBogota).slice(0, 7);
const PREVIOUS = monthPrefixShift(MONTH, -1);

function booking(patch: Partial<Booking>): Booking {
  return {
    id: mockId,
    publicCode: mockPublicCode,
    establishmentId: mockEstablishmentId,
    spaceId: mockSpaceId,
    playerId: mockPlayerId,
    createdByUserId: mockCreatedByUserId,
    startsAt: `${MONTH}-10T15:00:00.000Z`,
    endsAt: `${MONTH}-10T16:00:00.000Z`,
    status: sampleData.status,
    paymentMethod: sampleData.paymentMethod,
    totalMinor: sampleData.totalMinor,
    currency: sampleData.currency,
    expiresAt: null,
    createdAt: `${MONTH}-01T10:00:00.000Z`,
    updatedAt: `${MONTH}-01T10:00:00.000Z`,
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
              booking(makeBooking()),
              booking(makeCancelledBooking()),
              booking({
                id: mockId2,
                startsAt: `${PREVIOUS}-10T15:00:00.000Z`,
                totalMinor: sampleData.totalMinor2,
              }),
            ]
          : [booking(makeBooking2())],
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
        ? Promise.resolve([booking(makeBooking())])
        : Promise.reject(
            new ApiError(403, makeTenantForbiddenError()),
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
      id === 'e1' ? Promise.resolve([booking(makeBooking())]) : new Promise(() => {}),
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
          ? [booking(makeBooking3())]
          : [
              booking(makeBooking4()),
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
        ? makeCases()
        : makeCases2(),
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
        ? Promise.resolve(makeCases3())
        : Promise.reject(
            new ApiError(403, makeTenantForbiddenError()),
          ),
    );

    const { result } = renderHook(() => useOwnerDashboard(), { wrapper });

    await waitFor(() => expect(result.current.promotions.state).toBe('error'));

    expect(result.current.promotions.active).toBeNull();
    expect(result.current.promotions.codes).toBeNull();
    expect(result.current.promotions.feed).toEqual([]);
  });

  it('sin sedes no consulta reservas', () => {
    useOwnerCourts.mockReturnValue(makeUseOwnerCourtsResponse());

    const { result } = renderHook(() => useOwnerDashboard(), { wrapper });

    expect(result.current.hasVenues).toBe(false);
    expect(result.current.venues).toEqual([]);
    expect(fetchTenantBookings).not.toHaveBeenCalled();
    expect(result.current.totals.state).toBe('ready');
  });
});
