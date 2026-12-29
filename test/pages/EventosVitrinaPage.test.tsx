/** @vitest-environment jsdom */
import {
  publicEvent,
  makeCases,
  makeContext,
  makeSports,
  makeMockResetResponse,
  makeDraftSample,
} from './mocks/EventosVitrinaPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  context: {} as Record<string, unknown>,
  permissions: {} as Record<string, unknown>,
  sports: {} as Record<string, unknown>,
  competitions: {} as Record<string, unknown>,
  profile: vi.fn(),
}));

vi.mock('../../src/dashboard/useVenueContext', () => ({ useVenueContext: () => state.context }));
vi.mock('../../src/auth/usePermissions', () => ({ usePermissions: () => state.permissions }));
vi.mock('../../src/dashboard/useEventos', () => ({
  useEventSports: () => state.sports,
  usePlayerCompetitions: () => state.competitions,
}));
vi.mock('../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/establishments')>();
  return { ...actual, fetchPublicEstablishment: state.profile };
});

import { EventosVitrinaPage } from '../../src/pages/EventosVitrinaPage';

afterEach(cleanup);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={makeCases()}>
      <QueryClientProvider client={client}>
        <EventosVitrinaPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  state.context = makeContext();
  state.permissions = {
    requirePermission: vi.fn().mockReturnValue(true),
  };
  state.sports = makeSports();
  state.competitions = {
    data: [publicEvent],
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  };
  state.profile.mockReset().mockResolvedValue(makeMockResetResponse());
});

describe('EventosVitrinaPage', () => {
  it('muestra solo eventos públicos con ciudad, cupos y CTA', async () => {
    state.competitions = {
      ...state.competitions,
      data: makeDraftSample(),
    };
    renderPage();

    expect(await screen.findByText('Copa Abierta')).toBeTruthy();
    expect((await screen.findAllByText(/Bogotá/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Inscripción abierta/)).toBeTruthy();
    expect(screen.queryByText('Copa Privada')).toBeNull();
    expect(screen.queryByText('Copa Borrador')).toBeNull();
    expect(screen.getByRole('link', { name: 'Ver e inscribirme' }).getAttribute('href')).toBe(
      '/eventos/c1',
    );
  });

  it('explica el vacío sin eventos públicos', () => {
    state.competitions = { ...state.competitions, data: [] };
    renderPage();

    expect(screen.getByText(/No hay competencias públicas abiertas/)).toBeTruthy();
  });

  it('no muestra la vitrina sin permiso de lectura', () => {
    state.permissions = { requirePermission: vi.fn().mockReturnValue(false) };
    renderPage();

    expect(screen.getByText(/no tiene permiso para ver los eventos/)).toBeTruthy();
  });
});
