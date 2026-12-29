import type { Competition, Match, ScheduleBlock } from '../../../../../src/api/eventos';

export const competition: Competition = {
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

export const block: ScheduleBlock = {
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

export const mockEstablishmentId = "est-1";

export const makeMockResetResponse = () => ([match]);

export const makeActiveMockResetResponse = () => ([{ id: 'space-1', name: 'Cancha 1', status: 'active' as const, sport: 'futbol' as const }]);

export const makeMockResetResponse2 = () => ({ id: 'est-1', name: 'Sede Norte', timezone: 'America/Bogota' });

export const makeCalendarResponse = () => ([block]);

export const makeScheduleConflictError = () => ({
  status: 409,
  code: 'SCHEDULE_CONFLICT' as const,
  message: 'La franja está ocupada.',
  details: {
    spaceId: 'space-1',
    startsAt: '2027-03-05T10:00:00.000Z',
    endsAt: '2027-03-05T11:30:00.000Z',
    occupiedBy: 'match' as const,
    occupyingBookingId: 'bk-2',
    occupyingMatchId: 'match-9',
    occupyingStartsAt: '2027-03-05T10:30:00.000Z',
    occupyingEndsAt: '2027-03-05T12:00:00.000Z',
    occupyingPublicCode: 'EV9',
  },
});

export const makeInput = () => ({ target: { value: 'match-1' } });

export const makeCanchaInput = () => ({ target: { value: 'space-1' } });

export const makeFechaInput = () => ({ target: { value: '2027-03-05' } });

export const makeInicioInput = () => ({ target: { value: '10:00' } });

export const makeFinInput = () => ({ target: { value: '11:30' } });

export const makeMockResetResponse3 = () => ({
  id: 'est-1',
  name: 'Sede Norte',
  timezone: '',
});

export const makeFinInput2 = () => ({ target: { value: '12:00' } });

export const makeNotFoundError = () => ({ status: 404, code: 'NOT_FOUND' as const, message: 'No encontrado.' });
