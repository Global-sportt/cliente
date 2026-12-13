/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/client';
import type { Match, RegistrationWithCompetitor } from '../../../api/eventos';

const api = vi.hoisted(() => ({
  fetchMatches: vi.fn(),
  fetchRegistrations: vi.fn(),
  createMatch: vi.fn(),
  registerMatchResult: vi.fn(),
}));

vi.mock('../../../api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/eventos')>();
  return {
    ...actual,
    fetchMatches: api.fetchMatches,
    fetchRegistrations: api.fetchRegistrations,
    createMatch: api.createMatch,
    registerMatchResult: api.registerMatchResult,
  };
});

const venueApi = vi.hoisted(() => ({ fetchEstablishment: vi.fn() }));

vi.mock('../../../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/establishments')>();
  return {
    ...actual,
    fetchEstablishment: venueApi.fetchEstablishment,
  };
});

import { ToastProvider } from '../../ToastProvider';
import { EventoPartidos } from './EventoPartidos';

afterEach(cleanup);

const sport = { id: 's1', code: 'futbol', name: 'Fútbol' };

function registration(
  id: string,
  name: string,
  status: 'confirmed' | 'pending_payment' = 'confirmed',
): RegistrationWithCompetitor {
  return {
    id,
    competitionId: 'c1',
    teamId: `team-${id}`,
    userId: null,
    status,
    paymentMethod: 'cash',
    amountMinor: '0',
    currency: 'COP',
    paidAt: '2026-12-01T00:00:00.000Z',
    groupId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    teamName: name,
    playerName: null,
  };
}

const match: Match = {
  id: 'm1',
  competitionId: 'c1',
  groupId: null,
  homeRegistrationId: 'r1',
  awayRegistrationId: 'r2',
  status: 'played',
  scheduledAt: '2027-01-10T15:00:00.000Z',
  result: {
    id: 'res1',
    homeScore: 2,
    awayScore: 1,
    homeSets: null,
    awaySets: null,
    homeGames: null,
    awayGames: null,
    homeYellowCards: 1,
    homeRedCards: 0,
    awayYellowCards: 0,
    awayRedCards: 0,
    registeredAt: '2027-01-10T17:00:00.000Z',
  },
};

function eventTree(client: QueryClient, competitionId: string, canManage: boolean) {
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <EventoPartidos
          establishmentId="est-1"
          competitionId={competitionId}
          sport={sport}
          canManage={canManage}
        />
      </ToastProvider>
    </QueryClientProvider>
  );
}

function renderMatches(canManage = true, competitionId = 'c1') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const utils = render(eventTree(client, competitionId, canManage));
  return { ...utils, client };
}

beforeEach(() => {
  venueApi.fetchEstablishment.mockReset().mockResolvedValue({
    id: 'est-1',
    name: 'Sede Norte',
    timezone: 'America/Bogota',
  });
  api.fetchMatches.mockReset().mockResolvedValue([match]);
  api.fetchRegistrations
    .mockReset()
    .mockResolvedValue([registration('r1', 'Los Cóndores'), registration('r2', 'Atlético Sur')]);
  api.createMatch.mockReset().mockResolvedValue({ ...match, id: 'm2', status: 'scheduled', result: null });
  api.registerMatchResult.mockReset().mockResolvedValue(match);
});

describe('EventoPartidos', () => {
  it('lista el partido con nombres y marcador', async () => {
    renderMatches();

    expect(await screen.findByText('Los Cóndores vs Atlético Sur')).toBeTruthy();
    expect(screen.getByText('2–1')).toBeTruthy();
    expect(screen.getByText('Jugado')).toBeTruthy();
  });

  it('programa un partido entre inscripciones confirmadas', async () => {
    renderMatches();

    await screen.findByText('Los Cóndores vs Atlético Sur');
    fireEvent.change(screen.getByLabelText('Local'), { target: { value: 'r1' } });
    fireEvent.change(screen.getByLabelText('Visitante'), { target: { value: 'r2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Programar partido' }));

    await waitFor(() => expect(api.createMatch).toHaveBeenCalledTimes(1));
    expect(api.createMatch).toHaveBeenCalledWith('est-1', 'c1', {
      homeRegistrationId: 'r1',
      awayRegistrationId: 'r2',
    });
  });

  it('no permite el mismo equipo en los dos lados', async () => {
    renderMatches();

    await screen.findByText('Los Cóndores vs Atlético Sur');
    fireEvent.change(screen.getByLabelText('Local'), { target: { value: 'r1' } });
    fireEvent.change(screen.getByLabelText('Visitante'), { target: { value: 'r1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Programar partido' }));

    expect(await screen.findByText(/no puede jugar contra sí mismo/)).toBeTruthy();
    expect(api.createMatch).not.toHaveBeenCalled();
  });

  it('registra el resultado de fútbol con goles y tarjetas', async () => {
    renderMatches();

    await screen.findByText('Los Cóndores vs Atlético Sur');
    fireEvent.click(screen.getByRole('button', { name: 'Corregir resultado' }));

    const dialog = screen.getByRole('dialog');
    fireEvent.change(withinDialog(dialog, 'Los Cóndores'), { target: { value: '3' } });
    fireEvent.change(withinDialog(dialog, 'Atlético Sur'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar resultado' }));

    await waitFor(() => expect(api.registerMatchResult).toHaveBeenCalledTimes(1));
    expect(api.registerMatchResult.mock.calls[0].slice(0, 3)).toEqual([
      'est-1',
      'c1',
      'm1',
    ]);
    expect(api.registerMatchResult.mock.calls[0][3]).toMatchObject({
      homeScore: 3,
      awayScore: 2,
      homeYellowCards: 1,
    });
  });
});

function withinDialog(dialog: HTMLElement, label: string): HTMLInputElement {
  const inputs = Array.from(dialog.querySelectorAll('label')).filter((element) =>
    element.textContent?.includes(label),
  );
  const input = inputs[0]?.querySelector('input');
  if (!input) throw new Error(`No input for ${label}`);
  return input as HTMLInputElement;
}

describe('EventoPartidos: estados y ramas del resultado', () => {
  it('mientras carga muestra el aviso de partidos', () => {
    api.fetchMatches.mockReset().mockReturnValue(new Promise(() => {}));
    renderMatches();
    expect(screen.getByText('Cargando partidos…')).toBeTruthy();
  });

  it('un fallo del listado no oculta el error', async () => {
    api.fetchMatches
      .mockReset()
      .mockRejectedValue(new ApiError(400, { status: 400, code: 'FAILED', message: 'sin red' }));
    renderMatches();
    expect(await screen.findByText(/sin red/)).toBeTruthy();
  });

  it('sin inscripciones confirmadas no deja programar y lo explica', async () => {
    api.fetchRegistrations.mockReset().mockResolvedValue([]);
    renderMatches();

    expect(
      await screen.findByText(/al menos dos inscripciones confirmadas/),
    ).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Programar partido' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('sin partidos programados muestra el vacío', async () => {
    api.fetchMatches.mockReset().mockResolvedValue([]);
    renderMatches();

    expect(await screen.findByText('Todavía no hay partidos programados.')).toBeTruthy();
  });

  it('el jugador sin gestión no ve el formulario ni las acciones', async () => {
    renderMatches(false);

    await screen.findByText('Los Cóndores vs Atlético Sur');
    expect(screen.queryByRole('button', { name: 'Programar partido' })).toBeNull();
    expect(screen.queryByRole('button', { name: /resultado/ })).toBeNull();
  });

  it('programa con fecha opcional en el reloj de la sede', async () => {
    renderMatches();

    await screen.findByText('Los Cóndores vs Atlético Sur');
    fireEvent.change(screen.getByLabelText('Local'), { target: { value: 'r1' } });
    fireEvent.change(screen.getByLabelText('Visitante'), { target: { value: 'r2' } });
    fireEvent.change(screen.getByLabelText('Fecha (opcional)'), {
      target: { value: '2027-02-01T10:00' },
    });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Programar partido' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Programar partido' }));

    await waitFor(() => expect(api.createMatch).toHaveBeenCalledTimes(1));
    // 10:00 en Bogotá son las 15:00Z: la fecha va en el reloj de la sede.
    expect(api.createMatch.mock.calls[0][2].scheduledAt).toBe('2027-02-01T15:00:00.000Z');
  });

  it('al cambiar de competencia limpia el formulario y cierra el diálogo', async () => {
    const { client, rerender } = renderMatches();

    await screen.findByText('Los Cóndores vs Atlético Sur');
    fireEvent.change(screen.getByLabelText('Local'), { target: { value: 'r1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Corregir resultado' }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    rerender(eventTree(client, 'c2', true));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await screen.findByLabelText('Local') as HTMLSelectElement).value).toBe('');
  });

  it('si el alta falla muestra el error del API', async () => {
    api.createMatch.mockReset().mockRejectedValue(new Error('cupo lleno'));
    renderMatches();

    await screen.findByText('Los Cóndores vs Atlético Sur');
    fireEvent.change(screen.getByLabelText('Local'), { target: { value: 'r1' } });
    fireEvent.change(screen.getByLabelText('Visitante'), { target: { value: 'r2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Programar partido' }));

    expect(await screen.findByText('cupo lleno')).toBeTruthy();
  });

  it('cancelar cierra el diálogo sin guardar', async () => {
    renderMatches();

    await screen.findByText('Los Cóndores vs Atlético Sur');
    fireEvent.click(screen.getByRole('button', { name: 'Corregir resultado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.registerMatchResult).not.toHaveBeenCalled();
  });

  it('un marcador no entero se rechaza antes de llamar al API', async () => {
    renderMatches();

    await screen.findByText('Los Cóndores vs Atlético Sur');
    fireEvent.click(screen.getByRole('button', { name: 'Corregir resultado' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(withinDialog(dialog, 'Los Cóndores'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar resultado' }));

    expect(
      await screen.findByText('Los marcadores deben ser enteros.'),
    ).toBeTruthy();
    expect(api.registerMatchResult).not.toHaveBeenCalled();
  });

  it('en deportes de sets muestra games y los envía', async () => {
    const padel = { id: 's2', code: 'padel', name: 'Pádel' };
    const setsMatch: Match = {
      ...match,
      result: { ...match.result!, homeGames: 6, awayGames: 4 },
    };
    api.fetchMatches.mockReset().mockResolvedValue([setsMatch]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <EventoPartidos
            establishmentId="est-1"
            competitionId="c1"
            sport={padel}
            canManage
          />
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('2–1 (6–4 games)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Corregir resultado' }));
    const dialog = screen.getByRole('dialog');
    expect(withinDialog(dialog, 'Games local').value).toBe('6');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar resultado' }));

    await waitFor(() => expect(api.registerMatchResult).toHaveBeenCalledTimes(1));
    expect(api.registerMatchResult.mock.calls[0][3]).toMatchObject({
      homeGames: 6,
      awayGames: 4,
    });
  });

  it('un partido cancelado no ofrece registrar resultado', async () => {
    api.fetchMatches.mockReset().mockResolvedValue([{ ...match, status: 'cancelled' }]);
    renderMatches();

    const button = await screen.findByRole('button', { name: /resultado/ });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('EventoPartidos: éxito y error del resultado', () => {
  it('guardar el resultado avisa y refresca la tabla', async () => {
    const onChanged = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <EventoPartidos
            establishmentId="est-1"
            competitionId="c1"
            sport={sport}
            canManage
            onChanged={onChanged}
          />
        </ToastProvider>
      </QueryClientProvider>,
    );

    await screen.findByText('Los Cóndores vs Atlético Sur');
    fireEvent.click(screen.getByRole('button', { name: 'Corregir resultado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar resultado' }));

    expect(await screen.findByText('Resultado guardado')).toBeTruthy();
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it('si el resultado falla muestra el mensaje del API', async () => {
    api.registerMatchResult
      .mockReset()
      .mockRejectedValue(
        new ApiError(409, { status: 409, code: 'MATCH_LOCKED', message: 'partido cerrado' }),
      );
    renderMatches();

    await screen.findByText('Los Cóndores vs Atlético Sur');
    fireEvent.click(screen.getByRole('button', { name: 'Corregir resultado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar resultado' }));

    const alerts = await screen.findAllByText('partido cerrado');
    expect(alerts.length).toBeGreaterThan(0);
  });
});
