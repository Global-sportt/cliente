import type { Competition, RegistrationWithCompetitor } from '../../../../../src/api/eventos';

export const competition: Competition = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: { id: 's1', code: 'futbol', name: 'Fútbol' },
  name: 'Copa',
  modality: 'teams',
  status: 'published',
  registrationFeeMinor: '50000',
  currency: 'COP',
  tiebreakCriteria: [],
  matchDurationMinutes: 90,
  phases: [],
  prize: null,
  rules: null,
  registrationClosesAt: null,
  startsAt: null,
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const registration: RegistrationWithCompetitor = {
  id: 'r1',
  competitionId: 'c1',
  teamId: 't1',
  userId: null,
  status: 'pending_payment',
  paymentMethod: null,
  amountMinor: '50000',
  currency: 'COP',
  paidAt: null,
  groupId: null,
  createdAt: '2026-12-02T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  teamName: 'Los Cóndores',
  playerName: null,
};

export const mockEstablishmentId = "est-1";

export const makeMockResetResponse = () => ([registration]);

export const makeCancelledMockResetResponse = () => ({
  ...registration,
  status: 'cancelled' as const,
});

export const makeConfirmedMockResetResponse = () => ({
  registrationId: 'r1',
  status: 'confirmed' as const,
  paymentMethod: 'cash' as const,
  paidAt: '2026-12-03T00:00:00.000Z',
  amountMinor: '50000',
});

export const makeFailedError = () => ({ status: 400, code: 'FAILED' as const, message: 'sin inscripciones' });

export const makeMetodoInput = () => ({
  target: { value: 'transfer' },
});

export const makeFree = () => ({ ...competition, registrationFeeMinor: '0' });

export const makeRejectedFetchRegistrationsResponse = () => ([
  { ...registration, status: 'rejected' as const, paidAt: '2026-12-03T00:00:00.000Z', paymentMethod: 'cash' as const },
]);

export const makeConfirmedFetchRegistrationsResponse = () => ([
  {
    ...registration,
    teamId: null,
    teamName: null,
    playerName: 'Ana Pérez',
    status: 'confirmed' as const,
    paymentMethod: 'cash' as const,
    paidAt: '2026-12-03T00:00:00.000Z',
  },
]);
