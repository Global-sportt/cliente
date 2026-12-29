/** @vitest-environment jsdom */
import {
  sport,
  standings,
  mockEstablishmentId,
  mockCompetitionId,
  mockSportName,
  makeTableInput,
  makeNotFoundError,
  makeStandingsResponse,
} from './mocks/EventoTabla.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../../../src/api/client';

const api = vi.hoisted(() => ({ fetchStandings: vi.fn() }));

vi.mock('../../../../src/api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../src/api/eventos')>();
  return { ...actual, fetchStandings: api.fetchStandings };
});

import { EventoTabla } from '../../../../src/components/dashboard/eventos/EventoTabla';

afterEach(cleanup);

function renderTable(canRead = true, selectedSport = sport) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EventoTabla
        establishmentId={mockEstablishmentId}
        competitionId={mockCompetitionId}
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
      sportName: mockSportName,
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
    renderTable(true, makeTableInput());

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
      new ApiError(404, makeNotFoundError()),
    );
    renderTable();

    expect(await screen.findByText('Competencia no disponible.')).toBeTruthy();
  });

  it('avisa cuando todavía no hay resultados', async () => {
    api.fetchStandings.mockResolvedValue(makeStandingsResponse());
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
