import type { Competition, MyRegistration, Team } from '../../../src/api/eventos';

export const base: Competition = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: { id: 's1', code: 'futbol', name: 'Fútbol' },
  name: 'Copa de Verano',
  modality: 'teams',
  status: 'published',
  registrationFeeMinor: '50000',
  currency: 'COP',
  tiebreakCriteria: [],
  matchDurationMinutes: 90,
  phases: ['grupos'],
  prize: 'Trofeo',
  rules: null,
  registrationClosesAt: null,
  startsAt: null,
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  myRegistrationStatus: null,
};

const team: Team = {
  id: 'team-1',
  competitionId: 'c1',
  name: 'Los Cóndores',
  visibility: 'public',
  leaderId: 'u1',
  groupId: null,
  memberCount: 3,
  createdAt: '2026-12-01T00:00:00.000Z',
};

export const registration: MyRegistration = {
  id: 'r1',
  competitionId: 'c1',
  teamId: null,
  userId: 'u1',
  status: 'pending_payment',
  paymentMethod: null,
  amountMinor: '50000',
  currency: 'COP',
  paidAt: null,
  groupId: null,
  createdAt: '2026-12-02T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  competitionName: 'Copa de Verano',
  sportCode: 'futbol',
  teamName: null,
};

export const makeCases = () => (['/eventos/c1']);

export const makeMockResetResponse = () => ([team]);

export const makePendingPaymentMockResetResponse = () => ({
  team,
  registration: { ...registration, status: 'pending_payment' as const },
});

export const makeJoinedMockResetResponse = () => ({ teamId: 'team-1', status: 'joined' as const, requestId: null });

export const makePendingMockResetResponse = () => ({
  paymentId: 'p1',
  reference: 'ref',
  status: 'pending' as const,
  amountMinor: '50000',
  currency: 'COP' as const,
  checkout: {
    sessionId: 'sess-1',
    checkoutScriptUrl: 'https://checkout.davipay.test/checkout.js',
    testMode: true,
  },
});

export const makeNombreDelEquipoInput = () => ({
  target: { value: 'Nuevo Equipo' },
});

export const makePlayerCompetitionResponse = () => ({
  ...base,
  modality: 'individual' as const,
  myRegistrationStatus: 'pending_payment',
});

export const makeMyRegistrationsResponse = () => ([registration]);

export const makePlayerCompetitionResponse2 = () => ({ ...base, modality: 'individual' as const });

export const makeForbiddenError = () => ({ status: 403, code: 'FORBIDDEN' as const, message: 'La API no respondió.' });

export const makeInProgressFetchPlayerCompetitionResponse = () => ({
  ...base,
  modality: 'individual' as const,
  status: 'in_progress' as const,
});

export const makePlayerTeamsResponse = () => ([{ ...team, visibility: 'private' as const }]);

export const makePendingJoinTeamResponse = () => ({
  teamId: 'team-1',
  status: 'pending' as const,
  requestId: 'req-1',
});

export const makePlayerCompetitionResponse3 = () => ({
  ...base,
  modality: 'individual' as const,
  myRegistrationStatus: undefined,
});
