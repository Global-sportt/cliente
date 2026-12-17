/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { useOwnerDashboard, useOwnerPlan, useFirstAccessChecklist } = vi.hoisted(() => ({
  useOwnerDashboard: vi.fn(),
  useOwnerPlan: vi.fn(),
  useFirstAccessChecklist: vi.fn(),
}));

vi.mock('../../dashboard/useOwnerDashboard', () => ({ useOwnerDashboard }));
vi.mock('../../dashboard/useOwnerPlan', () => ({ useOwnerPlan }));
vi.mock('../../dashboard/useFirstAccessChecklist', () => ({ useFirstAccessChecklist }));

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
  promotions: {
    state: 'ready' as const,
    active: 3,
    codes: 5,
    feed: [],
  },
  role: { owner: true, staff: false },
  hasVenues: true,
  pending: false,
  error: false,
};

const checklist = {
  steps: [
    {
      id: 'space' as const,
      label: 'Crea tu primera cancha',
      hint: 'Nombre, deporte y duración del turno.',
      href: '/panel/e1/espacios',
      done: false,
      optional: false,
    },
  ],
  done: 0,
  total: 1,
  establishmentId: 'e1',
  queryKey: 'reservas:first-access-dismissed:v1:e1',
  pending: false,
  failed: false,
  dismissed: false,
  dismiss: vi.fn(),
  restore: vi.fn(),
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
    useFirstAccessChecklist.mockReset();
    useFirstAccessChecklist.mockReturnValue(checklist);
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
    const venues = within(screen.getByRole('region', { name: 'Mis establecimientos' }));
    expect(venues.queryByText('Agregar establecimiento')).toBeNull();
    expect(venues.getByRole('link', { name: /Ver todos/ }).getAttribute('href'))
      .toBe('/panel/establecimientos');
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

  it('toma las promociones del inicio de la API de la sede', () => {
    useOwnerDashboard.mockReturnValue({
      ...base,
      promotions: {
        state: 'ready' as const,
        active: 2,
        codes: 4,
        feed: [
          {
            id: 'p1',
            name: 'Noche de fútbol',
            description: 'Dos horas al precio de una.',
            spaceName: 'Cancha 1',
            discountPercentage: 20,
            startsAt: '2026-12-01T05:00:00.000Z',
            endsAt: '2026-12-31T04:59:59.999Z',
            createdAt: '2026-12-01T10:00:00.000Z',
            timeZone: 'America/Bogota',
            venueName: 'Cancha La Estrella',
          },
        ],
      },
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Promociones' }));

    const panel = screen.getByRole('tabpanel', { name: 'Promociones' });
    expect(within(panel).getByText('Noche de fútbol')).toBeTruthy();
    expect(within(panel).getByText('Cancha 1')).toBeTruthy();
    // La vigencia se pinta en el calendario local de la sede, no en UTC.
    expect(
      within(panel).getByText(/Vigencia: 01\/12\/2026 - 30\/12\/2026/),
    ).toBeTruthy();
    expect(within(panel).queryByText('Aún no hay promociones activas')).toBeNull();
  });

  it('sin datos fiables de descuentos los KPI quedan en guion', () => {
    useOwnerDashboard.mockReturnValue({
      ...base,
      promotions: { state: 'error' as const, active: null, codes: null, feed: [] },
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    const promotionsKpi = screen.getByText('Promociones activas').closest('.odash-kpi');
    const codesKpi = screen.getByText('Códigos creados').closest('.odash-kpi');
    expect(within(promotionsKpi as HTMLElement).getByText('—')).toBeTruthy();
    expect(within(codesKpi as HTMLElement).getByText('—')).toBeTruthy();
    expect(screen.queryByText('3')).toBeNull();
    expect(screen.queryByText('5')).toBeNull();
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
      promotions: { state: 'ready' as const, active: 0, codes: 0, feed: [] },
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

  it('no muestra el aviso si el estado de las promociones es desconocido', () => {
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
      promotions: { state: 'error' as const, active: null, codes: null, feed: [] },
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: 'Ver planes' })).toBeNull();
  });

  it('no muestra el aviso de planes al equipo', () => {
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
      role: { owner: false, staff: true },
      promotions: { state: 'ready' as const, active: 0, codes: 0, feed: [] },
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: 'Ver planes' })).toBeNull();
  });

  it('muestra el checklist de primer acceso del dueño', () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Primeros pasos de tu sede')).toBeTruthy();
    expect(screen.getByText('Crea tu primera cancha')).toBeTruthy();
    expect(useFirstAccessChecklist).toHaveBeenCalledWith('e1');
  });

  it('no muestra el checklist al equipo', () => {
    useOwnerDashboard.mockReturnValue({ ...base, role: { owner: false, staff: true } });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Primeros pasos de tu sede')).toBeNull();
    expect(useFirstAccessChecklist).toHaveBeenCalledWith('e1');
  });
});
