/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Competition, Match, ScheduleBlock } from '../../../api/eventos';
import { ApiError } from '../../../api/client';

const api = vi.hoisted(() => ({
  fetchCalendar: vi.fn(),
  fetchMatches: vi.fn(),
  createScheduleBlock: vi.fn(),
  updateScheduleBlock: vi.fn(),
  deleteScheduleBlock: vi.fn(),
  fetchSpaces: vi.fn(),
  fetchEstablishment: vi.fn(),
}));

vi.mock('../../../api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/eventos')>();
  return {
    ...actual,
    fetchCalendar: api.fetchCalendar,
    fetchMatches: api.fetchMatches,
    createScheduleBlock: api.createScheduleBlock,
    updateScheduleBlock: api.updateScheduleBlock,
    deleteScheduleBlock: api.deleteScheduleBlock,
  };
});

vi.mock('../../../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/establishments')>();
  return {
    ...actual,
    fetchSpaces: api.fetchSpaces,
    fetchEstablishment: api.fetchEstablishment,
  };
});

import { ToastProvider } from '../../ToastProvider';
import { EventoCalendario } from './EventoCalendario';

afterEach(cleanup);

const competition: Competition = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: { id: 'sport-1', code: 'futbol', name: 'Fútbol' },
  name: 'Copa',
  modality: 'teams',
  status: 'published',
  visibility: 'public',
  venues: [
    { establishmentId: 'est-1', name: 'Sede Norte', slug: 'norte', isPrimary: true },
    { establishmentId: 'est-2', name: 'Sede Sur', slug: 'sur', isPrimary: false },
  ],
  registrationFeeMinor: '0',
  currency: 'COP',
  tiebreakCriteria: [],
  matchDurationMinutes: 90,
  phases: ['grupos'],
  prize: null,
  rules: null,
  registrationClosesAt: null,
  startsAt: null,
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const match: Match = {
  id: 'match-1',
  competitionId: 'c1',
  groupId: null,
  homeRegistrationId: 'r1',
  awayRegistrationId: 'r2',
  status: 'scheduled',
  scheduledAt: null,
  result: null,
};

const block: ScheduleBlock = {
  id: 'block-1',
  competitionId: 'c1',
  match: { id: 'match-1', status: 'scheduled', homeName: 'A', awayName: 'B' },
  establishment: { id: 'est-1', name: 'Sede Norte', slug: 'norte' },
  space: { id: 'space-1', name: 'Cancha 1' },
  startsAt: '2027-03-05T10:00:00.000Z',
  endsAt: '2027-03-05T11:30:00.000Z',
  bookingId: 'bk-1',
  durationMinutes: 90,
};

function renderCalendar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <EventoCalendario establishmentId="est-1" competition={competition} canManage />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.fetchCalendar.mockReset().mockResolvedValue([]);
  api.fetchMatches.mockReset().mockResolvedValue([match]);
  api.createScheduleBlock.mockReset();
  api.updateScheduleBlock.mockReset().mockResolvedValue(block);
  api.deleteScheduleBlock.mockReset().mockResolvedValue(undefined);
  api.fetchSpaces
    .mockReset()
    .mockResolvedValue([{ id: 'space-1', name: 'Cancha 1', status: 'active', sport: 'futbol' }]);
  api.fetchEstablishment
    .mockReset()
    .mockResolvedValue({ id: 'est-1', name: 'Sede Norte', timezone: 'America/Bogota' });
});

describe('EventoCalendario', () => {
  it('lista los bloques de la competencia', async () => {
    api.fetchCalendar.mockResolvedValue([block]);

    renderCalendar();

    expect(await screen.findByText('A vs B')).toBeTruthy();
    expect(screen.getAllByText('Sede Norte').length).toBeGreaterThan(0);
    expect(screen.getByText('90 min')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Liberar' })).toBeTruthy();
  });

  it('conserva el formulario cuando la franja se solapa', async () => {
    api.createScheduleBlock.mockRejectedValue(
      new ApiError(409, {
        status: 409,
        code: 'SCHEDULE_CONFLICT',
        message: 'La franja está ocupada.',
        details: {
          spaceId: 'space-1',
          startsAt: '2027-03-05T10:00:00.000Z',
          endsAt: '2027-03-05T11:30:00.000Z',
          occupiedBy: 'match',
          occupyingBookingId: 'bk-2',
          occupyingMatchId: 'match-9',
          occupyingStartsAt: '2027-03-05T10:30:00.000Z',
          occupyingEndsAt: '2027-03-05T12:00:00.000Z',
          occupyingPublicCode: 'EV9',
        },
      }),
    );

    renderCalendar();

    const matchSelect = await screen.findByLabelText(/Partido/i);
    await waitFor(() => expect(screen.getByRole('option', { name: /match-1/ })).toBeTruthy());

    fireEvent.change(matchSelect, { target: { value: 'match-1' } });
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Cancha 1' })).toBeTruthy(),
    );
    fireEvent.change(screen.getByLabelText('Cancha'), { target: { value: 'space-1' } });
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2027-03-05' } });
    fireEvent.change(screen.getByLabelText('Inicio'), { target: { value: '10:00' } });
    fireEvent.change(screen.getByLabelText('Fin'), { target: { value: '11:30' } });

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
    api.fetchEstablishment.mockReset().mockResolvedValue({
      id: 'est-1',
      name: 'Sede Norte',
      timezone: '',
    });

    renderCalendar();

    const matchSelect = await screen.findByLabelText(/Partido/i);
    await waitFor(() => expect(screen.getByRole('option', { name: /match-1/ })).toBeTruthy());
    fireEvent.change(matchSelect, { target: { value: 'match-1' } });
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Cancha 1' })).toBeTruthy(),
    );
    fireEvent.change(screen.getByLabelText('Cancha'), { target: { value: 'space-1' } });
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2027-03-05' } });
    fireEvent.change(screen.getByLabelText('Inicio'), { target: { value: '10:00' } });
    fireEvent.change(screen.getByLabelText('Fin'), { target: { value: '11:30' } });

    expect(await screen.findByText(/reloj de la sede/)).toBeTruthy();
    const submit = screen.getByRole('button', { name: 'Reservar bloque' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(submit);

    expect(api.createScheduleBlock).not.toHaveBeenCalled();
  });

  it('reprograma un bloque existente sin crear otro', async () => {
    api.fetchCalendar.mockResolvedValue([block]);

    renderCalendar();

    fireEvent.click(await screen.findByRole('button', { name: 'Reprogramar' }));

    expect((screen.getByLabelText('Fecha') as HTMLInputElement).value).toBe('2027-03-05');
    fireEvent.change(screen.getByLabelText('Fin'), { target: { value: '12:00' } });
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
      new ApiError(404, { status: 404, code: 'NOT_FOUND', message: 'No encontrado.' }),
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
