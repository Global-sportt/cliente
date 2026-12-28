/** @vitest-environment jsdom */
import {
  competition,
  mockEstablishmentId,
  makeMockResetResponse,
  makeCancelledMockResetResponse,
  makeConfirmedMockResetResponse,
  makeFailedError,
  makeMetodoInput,
  makeFree,
  makeRejectedFetchRegistrationsResponse,
  makeConfirmedFetchRegistrationsResponse,
} from './mocks/EventoInscripciones.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../../src/api/client';

const api = vi.hoisted(() => ({
  fetchRegistrations: vi.fn(),
  updateRegistrationStatus: vi.fn(),
  payRegistration: vi.fn(),
}));

vi.mock('../../../../src/api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../src/api/eventos')>();
  return {
    ...actual,
    fetchRegistrations: api.fetchRegistrations,
    updateRegistrationStatus: api.updateRegistrationStatus,
    payRegistration: api.payRegistration,
  };
});

import { ToastProvider } from '../../../../src/components/ToastProvider';
import { EventoInscripciones } from '../../../../src/components/dashboard/eventos/EventoInscripciones';

afterEach(cleanup);

function renderTable(canManage = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <EventoInscripciones
          establishmentId={mockEstablishmentId}
          competition={competition}
          canManage={canManage}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.fetchRegistrations.mockReset().mockResolvedValue(makeMockResetResponse());
  api.updateRegistrationStatus.mockReset().mockResolvedValue(makeCancelledMockResetResponse());
  api.payRegistration.mockReset().mockResolvedValue(makeConfirmedMockResetResponse());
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
        new ApiError(400, makeFailedError()),
      );
    renderTable();
    expect(await screen.findByText('sin inscripciones')).toBeTruthy();
  });

  it('registra el pago por transferencia y permite cancelar el panel', async () => {
    renderTable();
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar pago' }));
    const panel = screen.getByRole('group', { name: 'Registrar pago' });

    fireEvent.change(within(panel).getByLabelText('Método'), makeMetodoInput());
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
    const free = makeFree();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <EventoInscripciones establishmentId={mockEstablishmentId} competition={free} canManage />
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Los Cóndores')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Registrar pago' })).toBeNull();
  });

  it('una inscripción rechazada no ofrece acciones', async () => {
    api.fetchRegistrations.mockResolvedValue(makeRejectedFetchRegistrationsResponse());
    renderTable();

    expect(await screen.findByText('Rechazada')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull();
  });

  it('un jugador sin equipo se etiqueta como jugador y usa su nombre', async () => {
    api.fetchRegistrations.mockResolvedValue(makeConfirmedFetchRegistrationsResponse());
    renderTable();

    expect(await screen.findByText('Ana Pérez')).toBeTruthy();
    expect(screen.getByText('Jugador')).toBeTruthy();
  });
});
