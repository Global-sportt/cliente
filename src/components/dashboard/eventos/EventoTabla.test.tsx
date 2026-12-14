/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Standings } from '../../../api/eventos';
import { ApiError } from '../../../api/client';

const api = vi.hoisted(() => ({ fetchStandings: vi.fn() }));

vi.mock('../../../api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/eventos')>();
  return { ...actual, fetchStandings: api.fetchStandings };
});

import { EventoTabla } from './EventoTabla';

afterEach(cleanup);

const sport = { id: 's1', code: 'futbol', name: 'Fútbol' };

const standings: Standings = {
  competitionId: 'c1',
  sportCode: 'futbol',
  sportName: 'Fútbol',
  modality: 'teams',
  groupId: null,
  phase: null,
  generatedAt: '2026-12-13T00:00:00.000Z',
  rows: [
    {
      position: 1,
      registrationId: 'r1',
      teamId: 't1',
      userId: null,
      competitorName: 'Los Cóndores',
      played: 3,
      won: 2,
      drawn: 1,
      lost: 0,
      points: 7,
      goalsFor: 8,
      goalsAgainst: 4,
      goalDifference: 4,
      yellowCards: 3,
      redCards: 0,
      setsFor: null,
      setsAgainst: null,
      setDifference: null,
      gamesFor: null,
      gamesAgainst: null,
      gameDifference: null,
    },
  ],
};

function renderTable(canRead = true, selectedSport = sport) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EventoTabla
        establishmentId="est-1"
        competitionId="c1"
        sport={selectedSport}
        canRead={canRead}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.fetchStandings.mockReset().mockResolvedValue(standings);
});

describe('EventoTabla', () => {
  it('muestra las columnas de fútbol', async () => {
    renderTable();

    expect(await screen.findByText('Los Cóndores')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'GF' })).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
  });

  it('cambia a sets y games en pádel', async () => {
    api.fetchStandings.mockResolvedValue({
      ...standings,
      sportCode: 'padel',
      sportName: 'Pádel',
      rows: [
        {
          ...standings.rows[0],
          points: 3,
          goalsFor: null,
          goalsAgainst: null,
          goalDifference: null,
          setsFor: 2,
          setsAgainst: 1,
          setDifference: 1,
          gamesFor: 12,
          gamesAgainst: 9,
          gameDifference: 3,
        },
      ],
    });
    renderTable(true, { id: 's2', code: 'padel', name: 'Pádel' });

    expect(await screen.findByRole('columnheader', { name: 'SF' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'DS' })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'TA' })).toBeNull();
  });

  it('no consulta la tabla sin permiso de lectura', () => {
    renderTable(false);

    expect(screen.getByText(/Necesitas el permiso de eventos/)).toBeTruthy();
    expect(api.fetchStandings).not.toHaveBeenCalled();
  });

  it('explica los errores de la API', async () => {
    api.fetchStandings.mockRejectedValue(
      new ApiError(404, { status: 404, code: 'NOT_FOUND', message: 'Competencia no disponible.' }),
    );
    renderTable();

    expect(await screen.findByText('Competencia no disponible.')).toBeTruthy();
  });

  it('avisa cuando todavía no hay resultados', async () => {
    api.fetchStandings.mockResolvedValue({ ...standings, rows: [] });
    renderTable();

    expect(await screen.findByText(/se llena cuando haya resultados/)).toBeTruthy();
  });
});

describe('EventoTabla: carga', () => {
  it('mientras calcula muestra el aviso', () => {
    api.fetchStandings.mockReset().mockReturnValue(new Promise(() => {}));
    renderTable();
    expect(screen.getByText('Calculando la tabla…')).toBeTruthy();
  });
});
