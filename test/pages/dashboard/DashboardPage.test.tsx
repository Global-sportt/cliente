/** @vitest-environment jsdom */
import {
  sampleData,
  base,
  mockEstablishmentId,
  makePlan,
  makeCapabilities,
  makeUseOwnerDashboardResponse,
  makeFeed,
  makePlan2,
  makeRole,
  makeUseOwnerDashboardResponse2,
} from './mocks/DashboardPage.mock';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { useOwnerDashboard, useOwnerPlan, useFirstAccessChecklist } = vi.hoisted(() => ({
  useOwnerDashboard: vi.fn(),
  useOwnerPlan: vi.fn(),
  useFirstAccessChecklist: vi.fn(),
}));

vi.mock('../../../src/dashboard/useOwnerDashboard', () => ({ useOwnerDashboard }));
vi.mock('../../../src/dashboard/useOwnerPlan', () => ({ useOwnerPlan }));
vi.mock('../../../src/dashboard/useFirstAccessChecklist', () => ({ useFirstAccessChecklist }));

import { DashboardPage } from '../../../src/pages/dashboard/DashboardPage';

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
  total: sampleData.total,
  establishmentId: mockEstablishmentId,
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
      establishmentId: mockEstablishmentId,
      plan: makePlan(),
      capabilities: makeCapabilities(),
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
    useOwnerDashboard.mockReturnValue(makeUseOwnerDashboardResponse());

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
        feed: makeFeed(),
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
      establishmentId: mockEstablishmentId,
      plan: makePlan2(),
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
      establishmentId: mockEstablishmentId,
      plan: makePlan2(),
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
      establishmentId: mockEstablishmentId,
      plan: makePlan2(),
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
      establishmentId: mockEstablishmentId,
      plan: makePlan2(),
      capabilities: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    useOwnerDashboard.mockReturnValue({
      ...base,
      role: makeRole(),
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
    useOwnerDashboard.mockReturnValue(makeUseOwnerDashboardResponse2());

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Primeros pasos de tu sede')).toBeNull();
    expect(useFirstAccessChecklist).toHaveBeenCalledWith('e1');
  });
});
