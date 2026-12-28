import type { Match, RegistrationWithCompetitor } from '../../../../../src/api/eventos';

export const sport = { id: 's1', code: 'futbol', name: 'Fútbol' };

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

export const match: Match = {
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

export const mockEstablishmentId = "est-1";

export const makeMockResetResponse = () => ({
  id: 'est-1',
  name: 'Sede Norte',
  timezone: 'America/Bogota',
});

export const makeMockResetResponse2 = () => ([match]);

export const makeMockResetResponse3 = () => ([registration('r1', 'Los Cóndores'), registration('r2', 'Atlético Sur')]);

export const makeScheduledMockResetResponse = () => ({ ...match, id: 'm2', status: 'scheduled' as const, result: null });

export const makeLocalInput = () => ({ target: { value: 'r1' } });

export const makeVisitanteInput = () => ({ target: { value: 'r2' } });

export const makeInput = () => ({ target: { value: '3' } });

export const makeInput2 = () => ({ target: { value: '2' } });

export const makeFailedError = () => ({ status: 400, code: 'FAILED' as const, message: 'sin red' });

export const makeFechaInput = () => ({
  target: { value: '2027-02-01T10:00' },
});

export const makeInput3 = () => ({ target: { value: 'x' } });

export const makePadel = () => ({ id: 's2', code: 'padel' as const, name: 'Pádel' });

export const mockCompetitionId = "c1";

export const makeCancelledMockResetResponse = () => ([{ ...match, status: 'cancelled' as const }]);

export const makeMatchLockedError = () => ({ status: 409, code: 'MATCH_LOCKED' as const, message: 'partido cerrado' });

export const sampleData = {
  c2Id: 'c2',
} as const;
