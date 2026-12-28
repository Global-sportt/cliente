/** @vitest-environment jsdom */
import {
  base,
  registration,
  makeCases,
  makeMockResetResponse,
  makePendingPaymentMockResetResponse,
  makeJoinedMockResetResponse,
  makePendingMockResetResponse,
  makeNombreDelEquipoInput,
  makePlayerCompetitionResponse,
  makeMyRegistrationsResponse,
  makePlayerCompetitionResponse2,
  makeForbiddenError,
  makeInProgressFetchPlayerCompetitionResponse,
  makePlayerTeamsResponse,
  makePendingJoinTeamResponse,
  makePlayerCompetitionResponse3,
} from './mocks/EventoJugadorPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../src/api/client';

const provider = vi.hoisted(() => ({ openDavipayCheckout: vi.fn() }));

vi.mock('../../src/lib/davipayCheckout', () => ({
  openDavipayCheckout: provider.openDavipayCheckout,
}));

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

vi.mock('../../src/api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/eventos')>();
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

import { ToastProvider } from '../../src/components/ToastProvider';
import { EventoJugadorPage } from '../../src/pages/EventoJugadorPage';

afterEach(cleanup);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={makeCases()}>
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
  api.fetchPlayerTeams.mockReset().mockResolvedValue(makeMockResetResponse());
  api.createTeam.mockReset().mockResolvedValue(makePendingPaymentMockResetResponse());
  api.joinTeam.mockReset().mockResolvedValue(makeJoinedMockResetResponse());
  api.fetchTeamJoinRequests.mockReset().mockResolvedValue([]);
  api.resolveTeamJoinRequest.mockReset().mockResolvedValue({});
  api.registerIndividual.mockReset().mockResolvedValue(registration);
  provider.openDavipayCheckout.mockReset().mockResolvedValue(true);
  api.startRegistrationCardPayment.mockReset().mockResolvedValue(makePendingMockResetResponse());
});

describe('EventoJugadorPage', () => {
  it('crea un equipo y permite unirse a uno público', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Copa de Verano' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Nombre del equipo/), makeNombreDelEquipoInput());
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
    api.fetchPlayerCompetition.mockResolvedValue(makePlayerCompetitionResponse());
    api.fetchMyRegistrations.mockResolvedValue(makeMyRegistrationsResponse());
    renderPage();

    expect(await screen.findByText('Pago pendiente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pagar con tarjeta' }));

    await waitFor(() =>
      expect(api.startRegistrationCardPayment).toHaveBeenCalledWith('r1'),
    );
  });

  it('si no puede leer mi inscripción ofrece reintentar y no deja inscribirse', async () => {
    api.fetchPlayerCompetition.mockResolvedValue(makePlayerCompetitionResponse2());
    api.fetchMyRegistrations.mockRejectedValueOnce(
      new ApiError(403, makeForbiddenError()),
    );
    renderPage();

    expect(await screen.findByText('No disponible')).toBeTruthy();
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    expect(
      (screen.getByRole('button', { name: 'Inscribirme' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    api.fetchMyRegistrations.mockResolvedValueOnce([]);
    fireEvent.click(retry);

    await waitFor(() => expect(api.fetchMyRegistrations).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Inscribirme' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
  });

  it('no inscribe si la competencia no está abierta', async () => {
    api.fetchPlayerCompetition.mockResolvedValue(makeInProgressFetchPlayerCompetitionResponse());
    renderPage();

    const button = (await screen.findByRole('button', {
      name: 'Inscribirme',
    })) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(api.registerIndividual).not.toHaveBeenCalled();
  });
});

describe('EventoJugadorPage: pago DaviPay con el contrato real', () => {
  function renderWithPendingPayment() {
    api.fetchPlayerCompetition.mockResolvedValue(makePlayerCompetitionResponse());
    api.fetchMyRegistrations.mockResolvedValue(makeMyRegistrationsResponse());
    renderPage();
  }

  it('abre el checkout con sessionId y script, y no confirma en el cliente', async () => {
    renderWithPendingPayment();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar con tarjeta' }));

    await waitFor(() =>
      expect(provider.openDavipayCheckout).toHaveBeenCalledWith(
        expect.objectContaining({
          checkout: {
            sessionId: 'sess-1',
            checkoutScriptUrl: 'https://checkout.davipay.test/checkout.js',
            testMode: true,
          },
        }),
        'onpage',
        // La sesión que pidió el pago: si cambia (logout), no se abre.
        { identity: expect.any(Function) },
      ),
    );
    expect(await screen.findByText('Pago en verificación')).toBeTruthy();
    expect(screen.queryByText(/inscripción confirmada/i)).toBeNull();
    expect(
      (screen.getByText('Pendiente de pago') as HTMLElement).textContent,
    ).toContain('Pendiente de pago');
  });

  it('si la pasarela falla muestra el error y permite reintentar', async () => {
    provider.openDavipayCheckout
      .mockRejectedValueOnce(new Error('No se pudo cargar el checkout de DaviPay.'))
      .mockResolvedValueOnce(true);
    renderWithPendingPayment();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar con tarjeta' }));
    expect(
      await screen.findByText('No se pudo cargar el checkout de DaviPay.'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Pagar con tarjeta' }));

    await waitFor(() => expect(provider.openDavipayCheckout).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Pago en verificación')).toBeTruthy();
    expect(api.startRegistrationCardPayment).toHaveBeenCalledTimes(2);
  });

  it('un equipo privado envía solicitud en vez de unirse directo', async () => {
    api.fetchPlayerTeams.mockResolvedValue(makePlayerTeamsResponse());
    api.joinTeam.mockResolvedValue(makePendingJoinTeamResponse());
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Solicitar ingreso' }));

    await waitFor(() => expect(api.joinTeam).toHaveBeenCalledWith('team-1'));
    expect(await screen.findByText('Solicitud enviada')).toBeTruthy();
    expect(screen.getByText('El líder del equipo debe aprobar tu ingreso.')).toBeTruthy();
  });

  it('un fallo del API de pago conserva el estado pendiente y su mensaje', async () => {
    api.startRegistrationCardPayment.mockRejectedValue(
      new Error('La pasarela no está configurada.'),
    );
    renderWithPendingPayment();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar con tarjeta' }));

    expect(
      await screen.findByText('La pasarela no está configurada.'),
    ).toBeTruthy();
    expect(provider.openDavipayCheckout).not.toHaveBeenCalled();
    expect(screen.getByText('Pendiente de pago')).toBeTruthy();
  });

  it('paga la inscripción personal aunque el detalle omita el estado', async () => {
    // El detalle del jugador puede no traer `myRegistrationStatus`: la
    // inscripción personal es la que decide y evita reinscribir.
    api.fetchPlayerCompetition.mockResolvedValue(makePlayerCompetitionResponse3());
    api.fetchMyRegistrations.mockResolvedValue(makeMyRegistrationsResponse());
    renderPage();

    expect(await screen.findByText('Pago pendiente')).toBeTruthy();
    expect(screen.getByText('Pendiente de pago')).toBeTruthy();

    const pay = screen.getByRole('button', { name: 'Pagar con tarjeta' }) as HTMLButtonElement;
    expect(pay.disabled).toBe(false);
    const enroll = screen.getByRole('button', { name: 'Ya estás inscrito' }) as HTMLButtonElement;
    expect(enroll.disabled).toBe(true);
    expect(api.registerIndividual).not.toHaveBeenCalled();

    fireEvent.click(pay);
    await waitFor(() => expect(api.startRegistrationCardPayment).toHaveBeenCalledWith('r1'));
  });

  it('si la sesión cambió no anuncia el pago que no se abrió', async () => {
    provider.openDavipayCheckout.mockResolvedValue(false);
    renderWithPendingPayment();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar con tarjeta' }));
    await waitFor(() => expect(provider.openDavipayCheckout).toHaveBeenCalledTimes(1));
    // El checkout no se abrió: el botón deja de estar en curso y no se avisa nada.
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Pagar con tarjeta' }).textContent,
      ).toBe('Pagar con tarjeta'),
    );
    expect(screen.queryByText('Pago en verificación')).toBeNull();
  });
});
