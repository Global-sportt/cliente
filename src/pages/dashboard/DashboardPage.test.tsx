/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { useOwnerDashboard, useOwnerPlan } = vi.hoisted(() => ({
  useOwnerDashboard: vi.fn(),
  useOwnerPlan: vi.fn(),
}));

vi.mock('../../dashboard/useOwnerDashboard', () => ({ useOwnerDashboard }));
vi.mock('../../dashboard/useOwnerPlan', () => ({ useOwnerPlan }));

import { DashboardPage } from './DashboardPage';

const base = {
  venues: [
    {
      id: 'e1',
      name: 'Cancha La Estrella',
      slug: 'estrella',
      active: true,
      href: '/panel/e1/espacios',
      city: 'Barranquilla',
      courts: 3,
      reservations: 24,
      pending: false,
      failed: false,
    },
    {
      id: 'e2',
      name: 'Cancha Villa Deportiva',
      slug: 'villa',
      active: true,
      href: '/panel/e2/espacios',
      city: 'Barranquilla',
      courts: 2,
      reservations: 18,
      pending: false,
      failed: false,
    },
  ],
  totals: {
    state: 'ready' as const,
    reservations: 42,
    income: { COP: 498750000n },
    currency: 'COP',
    mixedCurrency: false,
    reservationTrend: 15,
    incomeTrend: 22,
  },
  activity: [
    {
      id: 'b1:created',
      kind: 'booking' as const,
      title: 'Nueva reserva en Cancha 1',
      venue: 'Cancha La Estrella',
      at: new Date().toISOString(),
    },
  ],
  activityState: 'ready' as const,
  content: {
    promotionsActive: 3,
    codesCreated: 5,
    news: [],
    promotions: [],
  },
  hasVenues: true,
  pending: false,
  error: false,
};

describe('DashboardPage', () => {
  afterEach(cleanup);

  beforeEach(() => {
    useOwnerDashboard.mockReset();
    useOwnerDashboard.mockReturnValue(base);
    useOwnerPlan.mockReset();
    useOwnerPlan.mockReturnValue({
      establishmentId: 'e1',
      plan: { id: 'premium', name: 'Premium' },
      capabilities: ['plans.promotions'],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  it('pinta los KPI, las sedes y la actividad', () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('$ 4.987.500')).toBeTruthy();
    expect(screen.getByText('15%')).toBeTruthy();
    expect(screen.getByText('22%')).toBeTruthy();

    expect(screen.getByRole('heading', { name: 'Cancha La Estrella' })).toBeTruthy();
    expect(screen.getAllByText('Barranquilla')).toHaveLength(2);
    expect(screen.getByText(/24 reservas este mes/)).toBeTruthy();

    expect(screen.getByText('Nueva reserva en Cancha 1')).toBeTruthy();
    expect(screen.getByText('Actividad reciente')).toBeTruthy();
  });

  it('cambia de pestaña entre noticias y promociones', () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Aún no hay noticias publicadas')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Promociones' }));

    const panel = screen.getByRole('tabpanel', { name: 'Promociones' });
    expect(within(panel).getByText('Aún no hay promociones activas')).toBeTruthy();
    expect(within(panel).getByText(/ciudad donde está tu establecimiento/)).toBeTruthy();
  });

  it('sin totales confiables muestra guiones en vez de cifras', () => {
    useOwnerDashboard.mockReturnValue({
      ...base,
      totals: {
        ...base.totals,
        state: 'error',
        reservations: null,
        income: null,
        reservationTrend: null,
        incomeTrend: null,
      },
      activityState: 'error',
      activity: [],
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Reservas este mes')).toBeTruthy();
    expect(screen.getByText('Promociones activas')).toBeTruthy();
    expect(
      screen.getByText('No pudimos cargar la actividad de todas tus sedes.'),
    ).toBeTruthy();
    expect(screen.queryByText('42')).toBeNull();
  });

  it('muestra el aviso de planes solo en el plan Free sin promociones vigentes', () => {
    useOwnerPlan.mockReturnValue({
      establishmentId: 'e1',
      plan: { id: 'free', name: 'Free' },
      capabilities: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    useOwnerDashboard.mockReturnValue({
      ...base,
      content: { ...base.content, promotionsActive: 0 },
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /Publica promociones/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver planes' }).getAttribute('href')).toBe(
      '/panel/planes',
    );
  });

  it('oculta el aviso de planes si hay promociones activas', () => {
    useOwnerPlan.mockReturnValue({
      establishmentId: 'e1',
      plan: { id: 'free', name: 'Free' },
      capabilities: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: 'Ver planes' })).toBeNull();
  });
});
