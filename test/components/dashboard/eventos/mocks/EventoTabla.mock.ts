import type { Standings } from '../../../../../src/api/eventos';

export const sport = { id: 's1', code: 'futbol', name: 'Fútbol' };

export const standings: Standings = {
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

export const mockEstablishmentId = "est-1";

export const mockCompetitionId = "c1";

export const mockSportName = 'Pádel';

export const makeTableInput = () => ({ id: 's2', code: 'padel' as const, name: 'Pádel' });

export const makeNotFoundError = () => ({ status: 404, code: 'NOT_FOUND' as const, message: 'Competencia no disponible.' });

export const makeStandingsResponse = () => ({ ...standings, rows: [] });
