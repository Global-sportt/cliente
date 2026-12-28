/** @vitest-environment jsdom */
import {
  competition,
  block,
  mockEstablishmentId,
  makeMockResetResponse,
  makeActiveMockResetResponse,
  makeMockResetResponse2,
  makeCalendarResponse,
  makeScheduleConflictError,
  makeInput,
  makeCanchaInput,
  makeFechaInput,
  makeInicioInput,
  makeFinInput,
  makeMockResetResponse3,
  makeFinInput2,
  makeNotFoundError,
} from './mocks/EventoCalendario.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../../../src/api/client';

const api = vi.hoisted(() => ({
  fetchCalendar: vi.fn(),
  fetchMatches: vi.fn(),
  createScheduleBlock: vi.fn(),
  updateScheduleBlock: vi.fn(),
  deleteScheduleBlock: vi.fn(),
  fetchSpaces: vi.fn(),
  fetchEstablishment: vi.fn(),
}));

vi.mock('../../../../src/api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../src/api/eventos')>();
  return {
    ...actual,
    fetchCalendar: api.fetchCalendar,
    fetchMatches: api.fetchMatches,
    createScheduleBlock: api.createScheduleBlock,
    updateScheduleBlock: api.updateScheduleBlock,
    deleteScheduleBlock: api.deleteScheduleBlock,
  };
});

vi.mock('../../../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../src/api/establishments')>();
  return {
    ...actual,
    fetchSpaces: api.fetchSpaces,
    fetchEstablishment: api.fetchEstablishment,
  };
});

import { ToastProvider } from '../../../../src/components/ToastProvider';
import { EventoCalendario } from '../../../../src/components/dashboard/eventos/EventoCalendario';

afterEach(cleanup);

function renderCalendar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <EventoCalendario establishmentId={mockEstablishmentId} competition={competition} canManage />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.fetchCalendar.mockReset().mockResolvedValue([]);
  api.fetchMatches.mockReset().mockResolvedValue(makeMockResetResponse());
  api.createScheduleBlock.mockReset();
  api.updateScheduleBlock.mockReset().mockResolvedValue(block);
  api.deleteScheduleBlock.mockReset().mockResolvedValue(undefined);
  api.fetchSpaces
    .mockReset()
    .mockResolvedValue(makeActiveMockResetResponse());
  api.fetchEstablishment
    .mockReset()
    .mockResolvedValue(makeMockResetResponse2());
});

describe('EventoCalendario', () => {
  it('lista los bloques de la competencia', async () => {
    api.fetchCalendar.mockResolvedValue(makeCalendarResponse());

    renderCalendar();

    expect(await screen.findByText('A vs B')).toBeTruthy();
    expect(screen.getAllByText('Sede Norte').length).toBeGreaterThan(0);
    expect(screen.getByText('90 min')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Liberar' })).toBeTruthy();
  });

  it('conserva el formulario cuando la franja se solapa', async () => {
    api.createScheduleBlock.mockRejectedValue(
      new ApiError(409, makeScheduleConflictError()),
    );

    renderCalendar();

    const matchSelect = await screen.findByLabelText(/Partido/i);
    await waitFor(() => expect(screen.getByRole('option', { name: /match-1/ })).toBeTruthy());

    fireEvent.change(matchSelect, makeInput());
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Cancha 1' })).toBeTruthy(),
    );
    fireEvent.change(screen.getByLabelText('Cancha'), makeCanchaInput());
    fireEvent.change(screen.getByLabelText('Fecha'), makeFechaInput());
    fireEvent.change(screen.getByLabelText('Inicio'), makeInicioInput());
    fireEvent.change(screen.getByLabelText('Fin'), makeFinInput());

    fireEvent.click(screen.getByRole('button', { name: 'Reservar bloque' }));

    await waitFor(() => expect(api.createScheduleBlock).toHaveBeenCalled());
    // 10:00 en Bogotá son las 15:00Z: el bloque se crea en el reloj de la sede,
    // sin importar la zona del navegador que ejecuta la prueba.
    expect(api.createScheduleBlock.mock.calls[0][3]).toMatchObject({
      startsAt: '2027-03-05T15:00:00.000Z',
      endsAt: '2027-03-05T16:30:00.000Z',
    });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('ya la ocupa otro partido');
    expect(alert.textContent).toContain('EV9');
    expect((matchSelect as HTMLSelectElement).value).toBe('match-1');
    expect((screen.getByLabelText('Cancha') as HTMLSelectElement).value).toBe('space-1');
    expect((screen.getByLabelText('Fecha') as HTMLInputElement).value).toBe('2027-03-05');
    expect((screen.getByLabelText('Inicio') as HTMLInputElement).value).toBe('10:00');
    expect((screen.getByLabelText('Fin') as HTMLInputElement).value).toBe('11:30');
  });

  it('no reserva mientras falte la zona horaria de la sede', async () => {
    // Sin zona, el bloque se reservaría con la hora del navegador: mejor parar.
    api.fetchEstablishment.mockReset().mockResolvedValue(makeMockResetResponse3());

    renderCalendar();

    const matchSelect = await screen.findByLabelText(/Partido/i);
    await waitFor(() => expect(screen.getByRole('option', { name: /match-1/ })).toBeTruthy());
    fireEvent.change(matchSelect, makeInput());
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Cancha 1' })).toBeTruthy(),
    );
    fireEvent.change(screen.getByLabelText('Cancha'), makeCanchaInput());
    fireEvent.change(screen.getByLabelText('Fecha'), makeFechaInput());
    fireEvent.change(screen.getByLabelText('Inicio'), makeInicioInput());
    fireEvent.change(screen.getByLabelText('Fin'), makeFinInput());

    expect(await screen.findByText(/reloj de la sede/)).toBeTruthy();
    const submit = screen.getByRole('button', { name: 'Reservar bloque' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(submit);

    expect(api.createScheduleBlock).not.toHaveBeenCalled();
  });

  it('reprograma un bloque existente sin crear otro', async () => {
    api.fetchCalendar.mockResolvedValue(makeCalendarResponse());

    renderCalendar();

    fireEvent.click(await screen.findByRole('button', { name: 'Reprogramar' }));

    expect((screen.getByLabelText('Fecha') as HTMLInputElement).value).toBe('2027-03-05');
    fireEvent.change(screen.getByLabelText('Fin'), makeFinInput2());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar bloque' }));

    await waitFor(() => expect(api.updateScheduleBlock).toHaveBeenCalledTimes(1));
    expect(api.updateScheduleBlock.mock.calls[0].slice(0, 3)).toEqual([
      'est-1',
      'c1',
      'block-1',
    ]);
    expect(api.updateScheduleBlock.mock.calls[0][3]).toMatchObject({
      spaceId: 'space-1',
    });
    expect(api.createScheduleBlock).not.toHaveBeenCalled();
  });

  it('avisa cuando la API no publica el calendario', async () => {
    api.fetchCalendar.mockRejectedValue(
      new ApiError(404, makeNotFoundError()),
    );

    renderCalendar();

    expect(await screen.findByText(/No pudimos cargar el calendario/)).toBeTruthy();
  });
});

describe('EventoCalendario: carga', () => {
  it('mientras carga el calendario muestra el aviso', () => {
    api.fetchCalendar.mockReset().mockReturnValue(new Promise(() => {}));
    renderCalendar();
    expect(screen.getByText('Cargando el calendario…')).toBeTruthy();
  });
});
