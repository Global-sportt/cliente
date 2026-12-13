/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Competition, MyRegistration, Team } from '../api/eventos';

const api = vi.hoisted(() => ({
  fetchPlayerCompetition: vi.fn(),
  fetchMyRegistrations: vi.fn(),
  fetchPlayerTeams: vi.fn(),
  createTeam: vi.fn(),
  joinTeam: vi.fn(),
  fetchTeamJoinRequests: vi.fn(),
  resolveTeamJoinRequest: vi.fn(),
  registerIndividual: vi.fn(),
  startRegistrationCardPayment: vi.fn(),
}));

vi.mock('../api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/eventos')>();
  return {
    ...actual,
    fetchPlayerCompetition: api.fetchPlayerCompetition,
    fetchMyRegistrations: api.fetchMyRegistrations,
    fetchPlayerTeams: api.fetchPlayerTeams,
    createTeam: api.createTeam,
    joinTeam: api.joinTeam,
    fetchTeamJoinRequests: api.fetchTeamJoinRequests,
    resolveTeamJoinRequest: api.resolveTeamJoinRequest,
    registerIndividual: api.registerIndividual,
    startRegistrationCardPayment: api.startRegistrationCardPayment,
  };
});

import { ToastProvider } from '../components/ToastProvider';
import { EventoJugadorPage } from './EventoJugadorPage';

afterEach(cleanup);

const base: Competition = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: { id: 's1', code: 'futbol', name: 'Fútbol' },
  name: 'Copa de Verano',
  modality: 'teams',
  status: 'published',
  registrationFeeMinor: '50000',
  currency: 'COP',
  tiebreakCriteria: [],
  matchDurationMinutes: 90,
  phases: ['grupos'],
  prize: 'Trofeo',
  rules: null,
  registrationClosesAt: null,
  startsAt: null,
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  myRegistrationStatus: null,
};

const team: Team = {
  id: 'team-1',
  competitionId: 'c1',
  name: 'Los Cóndores',
  visibility: 'public',
  leaderId: 'u1',
  groupId: null,
  memberCount: 3,
  createdAt: '2026-12-01T00:00:00.000Z',
};

const registration: MyRegistration = {
  id: 'r1',
  competitionId: 'c1',
  teamId: null,
  userId: 'u1',
  status: 'pending_payment',
  paymentMethod: null,
  amountMinor: '50000',
  currency: 'COP',
  paidAt: null,
  groupId: null,
  createdAt: '2026-12-02T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  competitionName: 'Copa de Verano',
  sportCode: 'futbol',
  teamName: null,
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/eventos/c1']}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <Routes>
            <Route path="/eventos/:competitionId" element={<EventoJugadorPage />} />
          </Routes>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  api.fetchPlayerCompetition.mockReset().mockResolvedValue(base);
  api.fetchMyRegistrations.mockReset().mockResolvedValue([]);
  api.fetchPlayerTeams.mockReset().mockResolvedValue([team]);
  api.createTeam.mockReset().mockResolvedValue({
    team,
    registration: { ...registration, status: 'pending_payment' },
  });
  api.joinTeam.mockReset().mockResolvedValue({ teamId: 'team-1', status: 'joined', requestId: null });
  api.fetchTeamJoinRequests.mockReset().mockResolvedValue([]);
  api.resolveTeamJoinRequest.mockReset().mockResolvedValue({});
  api.registerIndividual.mockReset().mockResolvedValue(registration);
  api.startRegistrationCardPayment.mockReset().mockResolvedValue({
    paymentId: 'p1',
    reference: 'ref',
    status: 'pending',
    amountMinor: '50000',
    currency: 'COP',
    checkout: { sessionId: 'sess-1' },
  });
});

describe('EventoJugadorPage', () => {
  it('crea un equipo y permite unirse a uno público', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Copa de Verano' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Nombre del equipo/), {
      target: { value: 'Nuevo Equipo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear equipo y liderar' }));

    await waitFor(() =>
      expect(api.createTeam).toHaveBeenCalledWith('c1', {
        name: 'Nuevo Equipo',
        visibility: 'public',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Unirme' }));
    await waitFor(() => expect(api.joinTeam).toHaveBeenCalledWith('team-1'));
  });

  it('inscribe individualmente y ofrece el pago con tarjeta', async () => {
    api.fetchPlayerCompetition.mockResolvedValue({
      ...base,
      modality: 'individual',
      myRegistrationStatus: 'pending_payment',
    });
    api.fetchMyRegistrations.mockResolvedValue([registration]);
    renderPage();

    expect(await screen.findByText('Pago pendiente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pagar con tarjeta' }));

    await waitFor(() =>
      expect(api.startRegistrationCardPayment).toHaveBeenCalledWith('r1'),
    );
  });

  it('no inscribe si la competencia no está abierta', async () => {
    api.fetchPlayerCompetition.mockResolvedValue({
      ...base,
      modality: 'individual',
      status: 'in_progress',
    });
    renderPage();

    const button = (await screen.findByRole('button', {
      name: 'Inscribirme',
    })) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(api.registerIndividual).not.toHaveBeenCalled();
  });
});
