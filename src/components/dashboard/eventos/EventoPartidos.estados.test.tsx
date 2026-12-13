/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Match, RegistrationWithCompetitor, Sport } from '../../../api/eventos';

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

const futbol: Sport = { id: 's1', code: 'futbol', name: 'Fútbol' };
const padel: Sport = { id: 's2', code: 'padel', name: 'Pádel' };

function registration(
  id: string,
  teamName: string | null,
  options: {
    playerName?: string | null;
    status?: 'confirmed' | 'pending_payment';
  } = {},
): RegistrationWithCompetitor {
  return {
    id,
    competitionId: 'c1',
    teamId: `team-${id}`,
    userId: options.playerName ? `user-${id}` : null,
    status: options.status ?? 'confirmed',
    paymentMethod: 'cash',
    amountMinor: '0',
    currency: 'COP',
    paidAt: '2026-12-01T00:00:00.000Z',
    groupId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    teamName,
    playerName: options.playerName ?? null,
  };
}

function match(overrides: Partial<Match> = {}): Match {
  return {
    id: 'm1',
    competitionId: 'c1',
    groupId: null,
    homeRegistrationId: 'r1',
    awayRegistrationId: 'r2',
    status: 'played',
    scheduledAt: '2027-01-10T15:00:00.000Z',
    result: null,
    ...overrides,
  };
}

function renderMatches(options: { canManage?: boolean; sport?: Sport; onChanged?: () => void } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <EventoPartidos
          establishmentId="est-1"
          competitionId="c1"
          sport={options.sport ?? futbol}
          canManage={options.canManage ?? true}
          onChanged={options.onChanged}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

function inputFor(container: HTMLElement, label: string): HTMLInputElement {
  const field = Array.from(container.querySelectorAll('label')).find((element) =>
    element.textContent?.includes(label),
  );
  const input = field?.querySelector('input');
  if (!input) throw new Error(`No hay input para ${label}`);
  return input as HTMLInputElement;
}

beforeEach(() => {
  venueApi.fetchEstablishment.mockReset().mockResolvedValue({
    id: 'est-1',
    name: 'Sede Norte',
    timezone: 'America/Bogota',
  });
  api.fetchMatches.mockReset().mockResolvedValue([]);
  api.fetchRegistrations
    .mockReset()
    .mockResolvedValue([
      registration('r1', 'Los Cóndores'),
      registration('r2', 'Atlético Sur'),
    ]);
  api.createMatch.mockReset().mockResolvedValue(match({ id: 'm2', status: 'scheduled' }));
  api.registerMatchResult.mockReset().mockResolvedValue(match());
});

describe('EventoPartidos · estados y reglas de negocio', () => {
  it('anuncia que faltan dos inscripciones confirmadas y bloquea la programación', async () => {
    api.fetchRegistrations.mockResolvedValue([
      registration('r1', 'Los Cóndores'),
      registration('r3', 'Deportivo Pago', { status: 'pending_payment' }),
    ]);
    renderMatches();

    expect(
      await screen.findByText(/Hacen falta al menos dos inscripciones confirmadas/),
    ).toBeTruthy();
    const submit = screen.getByRole('button', { name: 'Programar partido' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    // Solo se ofrecen las confirmadas: la inscripción en pago no puede jugar.
    const options = Array.from(
      screen.getAllByRole('combobox')[0].querySelectorAll('option'),
    ).map((option) => option.textContent);
    expect(options).toContain('Los Cóndores');
    expect(options).not.toContain('Deportivo Pago');
  });

  it('muestra el vacío y ninguna acción cuando no hay partidos ni gestión', async () => {
    renderMatches({ canManage: false });

    expect(await screen.findByText('Todavía no hay partidos programados.')).toBeTruthy();
    expect(screen.queryByText('Programar partido')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('deja el partido sin resultado como «Sin resultado»', async () => {
    api.fetchMatches.mockResolvedValue([match({ status: 'scheduled', result: null })]);
    renderMatches();

    expect(await screen.findByText('Sin resultado')).toBeTruthy();
    const row = screen.getAllByRole('row')[1];
    expect(within(row).getByText('Programado')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Registrar resultado' })).toBeTruthy();
  });

  it('no permite registrar el resultado de un partido cancelado', async () => {
    api.fetchMatches.mockResolvedValue([match({ status: 'cancelled', result: null })]);
    renderMatches();

    expect(await screen.findByText('Cancelado')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Registrar resultado' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('resuelve el nombre del lado por jugador y cae al genérico si no hay nombre', async () => {
    api.fetchRegistrations.mockResolvedValue([
      registration('r1', null, { playerName: 'Ana Pérez' }),
      registration('r2', null),
    ]);
    api.fetchMatches.mockResolvedValue([match()]);
    renderMatches();

    expect(await screen.findByText('Ana Pérez vs Inscripción')).toBeTruthy();
  });

  it('incluye la fecha programada en ISO al crear el partido', async () => {
    renderMatches();
    await screen.findAllByRole('combobox');

    fireEvent.change(screen.getByLabelText('Local'), { target: { value: 'r1' } });
    fireEvent.change(screen.getByLabelText('Visitante'), { target: { value: 'r2' } });
    fireEvent.change(screen.getByLabelText('Fecha (opcional)'), {
      target: { value: '2027-01-10T15:00' },
    });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Programar partido' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Programar partido' }));

    await waitFor(() => expect(api.createMatch).toHaveBeenCalledTimes(1));
    // 15:00 en Bogotá son las 20:00Z: la fecha va en el reloj de la sede.
    expect(api.createMatch.mock.calls[0][2]).toEqual({
      homeRegistrationId: 'r1',
      awayRegistrationId: 'r2',
      scheduledAt: '2027-01-10T20:00:00.000Z',
    });
  });

  it('muestra el error de la API al programar sin cerrar el formulario', async () => {
    api.createMatch.mockRejectedValue(new Error('La inscripción ya está en otro partido.'));
    renderMatches();
    await screen.findAllByRole('combobox');

    fireEvent.change(screen.getByLabelText('Local'), { target: { value: 'r1' } });
    fireEvent.change(screen.getByLabelText('Visitante'), { target: { value: 'r2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Programar partido' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Programar partido' })).toBeTruthy();
  });

  it('no guarda un marcador que no es entero', async () => {
    api.fetchMatches.mockResolvedValue([match({ status: 'scheduled', result: null })]);
    renderMatches();

    fireEvent.click(await screen.findByRole('button', { name: 'Registrar resultado' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(inputFor(dialog, 'Los Cóndores'), { target: { value: '2.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar resultado' }));

    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0));
    expect(api.registerMatchResult).not.toHaveBeenCalled();
  });

  it('guarda sets y games en deportes de raqueta y deja 0 si se omiten', async () => {
    api.fetchMatches.mockResolvedValue([match({ status: 'scheduled', result: null })]);
    renderMatches({ sport: padel });

    fireEvent.click(await screen.findByRole('button', { name: 'Registrar resultado' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(inputFor(dialog, 'Los Cóndores'), { target: { value: '2' } });
    fireEvent.change(inputFor(dialog, 'Atlético Sur'), { target: { value: '1' } });
    expect(inputFor(dialog, 'Games local')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar resultado' }));

    await waitFor(() => expect(api.registerMatchResult).toHaveBeenCalledTimes(1));
    expect(api.registerMatchResult.mock.calls[0][3]).toEqual({
      homeScore: 2,
      awayScore: 1,
      homeGames: 0,
      awayGames: 0,
    });
  });

  it('muestra el marcador con games cuando el deporte es de raqueta', async () => {
    api.fetchMatches.mockResolvedValue([
      match({
        result: {
          id: 'res1',
          homeScore: 2,
          awayScore: 1,
          homeSets: null,
          awaySets: null,
          homeGames: 6,
          awayGames: 4,
          homeYellowCards: 0,
          homeRedCards: 0,
          awayYellowCards: 0,
          awayRedCards: 0,
          registeredAt: '2027-01-10T17:00:00.000Z',
        },
      }),
    ]);
    renderMatches({ sport: padel });

    expect(await screen.findByText('2–1 (6–4 games)')).toBeTruthy();
  });

  it('avisa cuando el resultado no se pudo guardar y mantiene el diálogo abierto', async () => {
    api.fetchMatches.mockResolvedValue([match({ status: 'scheduled', result: null })]);
    api.registerMatchResult.mockRejectedValue(new Error('El marcador ya fue registrado.'));
    renderMatches();

    fireEvent.click(await screen.findByRole('button', { name: 'Registrar resultado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar resultado' }));

    expect(await screen.findByText('El marcador ya fue registrado.')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('cierra el diálogo de resultado sin guardar nada', async () => {
    api.fetchMatches.mockResolvedValue([match({ status: 'scheduled', result: null })]);
    renderMatches();

    fireEvent.click(await screen.findByRole('button', { name: 'Registrar resultado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.registerMatchResult).not.toHaveBeenCalled();
  });

  it('propaga el error de carga de partidos', async () => {
    api.fetchMatches.mockRejectedValue(new Error('No pudimos cargar los partidos.'));
    renderMatches();

    expect(await screen.findByText('No pudimos cargar los partidos.', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
