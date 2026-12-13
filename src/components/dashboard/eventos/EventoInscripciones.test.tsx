/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/client';
import type { Competition, RegistrationWithCompetitor } from '../../../api/eventos';

const api = vi.hoisted(() => ({
  fetchRegistrations: vi.fn(),
  updateRegistrationStatus: vi.fn(),
  payRegistration: vi.fn(),
}));

vi.mock('../../../api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/eventos')>();
  return {
    ...actual,
    fetchRegistrations: api.fetchRegistrations,
    updateRegistrationStatus: api.updateRegistrationStatus,
    payRegistration: api.payRegistration,
  };
});

import { ToastProvider } from '../../ToastProvider';
import { EventoInscripciones } from './EventoInscripciones';

afterEach(cleanup);

const competition: Competition = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: { id: 's1', code: 'futbol', name: 'Fútbol' },
  name: 'Copa',
  modality: 'teams',
  status: 'published',
  registrationFeeMinor: '50000',
  currency: 'COP',
  tiebreakCriteria: [],
  matchDurationMinutes: 90,
  phases: [],
  prize: null,
  rules: null,
  registrationClosesAt: null,
  startsAt: null,
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const registration: RegistrationWithCompetitor = {
  id: 'r1',
  competitionId: 'c1',
  teamId: 't1',
  userId: null,
  status: 'pending_payment',
  paymentMethod: null,
  amountMinor: '50000',
  currency: 'COP',
  paidAt: null,
  groupId: null,
  createdAt: '2026-12-02T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  teamName: 'Los Cóndores',
  playerName: null,
};

function renderTable(canManage = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <EventoInscripciones
          establishmentId="est-1"
          competition={competition}
          canManage={canManage}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.fetchRegistrations.mockReset().mockResolvedValue([registration]);
  api.updateRegistrationStatus.mockReset().mockResolvedValue({
    ...registration,
    status: 'cancelled',
  });
  api.payRegistration.mockReset().mockResolvedValue({
    registrationId: 'r1',
    status: 'confirmed',
    paymentMethod: 'cash',
    paidAt: '2026-12-03T00:00:00.000Z',
    amountMinor: '50000',
  });
});

describe('EventoInscripciones', () => {
  it('lista la inscripción con su estado y monto', async () => {
    renderTable();

    expect(await screen.findByText('Los Cóndores')).toBeTruthy();
    expect(screen.getByText('Pendiente de pago')).toBeTruthy();
    expect(screen.getByText(/50\.000/)).toBeTruthy();
  });

  it('registra el pago manual en efectivo', async () => {
    renderTable();

    fireEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }));
    const panel = screen.getByRole('group', { name: 'Registrar pago' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Registrar pago' }));

    await waitFor(() => expect(api.payRegistration).toHaveBeenCalledWith('est-1', 'c1', 'r1', 'cash'));
  });

  it('cambia el estado de la inscripción', async () => {
    renderTable();

    fireEvent.click(await screen.findByRole('button', { name: 'Rechazar' }));

    await waitFor(() =>
      expect(api.updateRegistrationStatus).toHaveBeenCalledWith(
        'est-1',
        'c1',
        'r1',
        'rejected',
      ),
    );
  });

  it('no ofrece acciones sin permiso de gestión', async () => {
    renderTable(false);

    expect(await screen.findByText('Los Cóndores')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Registrar pago' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull();
  });

  it('muestra el vacío sin inscripciones', async () => {
    api.fetchRegistrations.mockResolvedValue([]);
    renderTable();

    expect(await screen.findByText(/Todavía no hay inscripciones/)).toBeTruthy();
  });
});

describe('EventoInscripciones: pago, carga y errores', () => {
  it('mientras carga muestra el aviso', () => {
    api.fetchRegistrations.mockReset().mockReturnValue(new Promise(() => {}));
    renderTable();
    expect(screen.getByText('Cargando inscripciones…')).toBeTruthy();
  });

  it('un fallo del listado se muestra con su mensaje', async () => {
    api.fetchRegistrations
      .mockReset()
      .mockRejectedValue(
        new ApiError(400, { status: 400, code: 'FAILED', message: 'sin inscripciones' }),
      );
    renderTable();
    expect(await screen.findByText('sin inscripciones')).toBeTruthy();
  });

  it('registra el pago por transferencia y permite cancelar el panel', async () => {
    renderTable();
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }));
    const panel = screen.getByRole('group', { name: 'Registrar pago' });

    fireEvent.change(within(panel).getByLabelText('Método'), {
      target: { value: 'transfer' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Registrar pago' }));

    await waitFor(() =>
      expect(api.payRegistration).toHaveBeenCalledWith('est-1', 'c1', 'r1', 'transfer'),
    );
  });

  it('cancelar el panel no registra el pago', async () => {
    renderTable();
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }));
    const panel = screen.getByRole('group', { name: 'Registrar pago' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('group', { name: 'Registrar pago' })).toBeNull();
    expect(api.payRegistration).not.toHaveBeenCalled();
  });

  it('un fallo del pago se muestra sin cerrar el panel', async () => {
    api.payRegistration.mockRejectedValue(new Error('caja cerrada'));
    renderTable();
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }));
    const panel = screen.getByRole('group', { name: 'Registrar pago' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Registrar pago' }));

    expect(await screen.findByText('caja cerrada')).toBeTruthy();
  });

  it('una competencia sin costo no ofrece registrar pago', async () => {
    const free = { ...competition, registrationFeeMinor: '0' };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <EventoInscripciones establishmentId="est-1" competition={free} canManage />
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Los Cóndores')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Registrar pago' })).toBeNull();
  });

  it('una inscripción rechazada no ofrece acciones', async () => {
    api.fetchRegistrations.mockResolvedValue([
      { ...registration, status: 'rejected', paidAt: '2026-12-03T00:00:00.000Z', paymentMethod: 'cash' },
    ]);
    renderTable();

    expect(await screen.findByText('Rechazada')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull();
  });

  it('un jugador sin equipo se etiqueta como jugador y usa su nombre', async () => {
    api.fetchRegistrations.mockResolvedValue([
      {
        ...registration,
        teamId: null,
        teamName: null,
        playerName: 'Ana Pérez',
        status: 'confirmed',
        paymentMethod: 'cash',
        paidAt: '2026-12-03T00:00:00.000Z',
      },
    ]);
    renderTable();

    expect(await screen.findByText('Ana Pérez')).toBeTruthy();
    expect(screen.getByText('Jugador')).toBeTruthy();
  });
});
