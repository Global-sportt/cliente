import type { Match, RegistrationWithCompetitor, Sport } from '../../../../../src/api/eventos';

export const futbol: Sport = { id: 's1', code: 'futbol', name: 'Fútbol' };

export const padel: Sport = { id: 's2', code: 'padel', name: 'Pádel' };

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

export function match(overrides: Partial<Match> = {}): Match {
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

export const mockEstablishmentId = "est-1";

export const mockCompetitionId = "c1";

export const makeMockResetResponse = () => ({
  id: 'est-1',
  name: 'Sede Norte',
  timezone: 'America/Bogota',
});

export const makeMockResetResponse2 = () => ([
  registration('r1', 'Los Cóndores'),
  registration('r2', 'Atlético Sur'),
]);

export const makeScheduledMatch = () => ({ id: 'm2', status: 'scheduled' as const });

export const makePendingPaymentFetchRegistrationsResponse = () => ([
  registration('r1', 'Los Cóndores'),
  registration('r3', 'Deportivo Pago', { status: 'pending_payment' as const }),
]);

export const makeMatchesInput = () => ({ canManage: false });

export const makeScheduledFetchMatchesResponse = () => ([match({ status: 'scheduled' as const, result: null })]);

export const makeCancelledFetchMatchesResponse = () => ([match({ status: 'cancelled' as const, result: null })]);

export const makeRegistrationsResponse = () => ([
  registration('r1', null, { playerName: 'Ana Pérez' }),
  registration('r2', null),
]);

export const makeMatchesResponse = () => ([match()]);

export const makeLocalInput = () => ({ target: { value: 'r1' } });

export const makeVisitanteInput = () => ({ target: { value: 'r2' } });

export const makeFechaInput = () => ({
  target: { value: '2027-01-10T15:00' },
});

export const makeInput = () => ({ target: { value: '2.5' } });

export const makeInput2 = () => ({ target: { value: '2' } });

export const makeInput3 = () => ({ target: { value: '1' } });

export const makeMatchesResponse2 = () => ([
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
