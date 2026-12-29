import type { Competition } from '../../../../../src/api/eventos';

export const SPORTS = [
  { id: 'sport-futbol', code: 'futbol', name: 'Fútbol' },
  { id: 'sport-padel', code: 'padel', name: 'Pádel' },
];

export const VENUES = [
  { id: 'est-1', name: 'Sede Norte' },
  { id: 'est-2', name: 'Sede Sur' },
];

export const competition: Competition = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: SPORTS[0],
  name: 'Copa Vieja',
  modality: 'teams',
  status: 'draft',
  visibility: 'public',
  venues: [
    { establishmentId: 'est-1', name: 'Sede Norte', slug: 'norte', isPrimary: true },
    { establishmentId: 'est-2', name: 'Sede Sur', slug: 'sur', isPrimary: false },
  ],
  registrationFeeMinor: '50000',
  currency: 'COP',
  tiebreakCriteria: ['puntos'],
  matchDurationMinutes: 90,
  phases: ['grupos', 'final'],
  prize: null,
  rules: null,
  registrationClosesAt: null,
  startsAt: null,
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

export const datedCompetition: Competition = {
  ...competition,
  registrationClosesAt: '2027-04-09T14:00:00.000Z',
  startsAt: '2027-04-10T14:00:00.000Z',
  endsAt: '2027-04-10T22:00:00.000Z',
};

export const mockEstablishmentId = "est-1";

export const makeMockResetResponse = () => ({
  id: 'est-1',
  name: 'Sede Norte',
  timezone: 'America/Bogota',
});

export const makePublishedMockResetResponse = () => ({
  id: 'c-new',
  name: 'Copa Nueva',
  status: 'published' as const,
});

export const makeDraftMockResetResponse = () => ({
  id: 'c1',
  name: 'Copa Vieja',
  status: 'draft' as const,
});

export const makeInput = () => ({
  target: { value: 'Copa Nueva' },
});

export const makeInput2 = () => ({ target: { value: 'sport-padel' } });

export const makeInput3 = () => ({
  target: { value: '50.000' },
});

export const makeInput4 = () => ({
  target: { value: 'Copa Corregida' },
});

export const makeInput5 = () => ({ target: { value: 'ab' } });

export const makeInput6 = () => ({ target: { value: '   ' } });

export const makeInput7 = () => ({
  target: { value: '2027-04-10T09:00' },
});

export const makeMockResetResponse2 = () => ({
  id: 'est-1',
  name: 'Sede Norte',
  timezone: '',
});

export const makeInput8 = () => ({
  target: { value: '2027-04-10T08:30' },
});

export const makeIdAndName = () => ({ id: 'est-1', name: 'Sede Norte', timezone: 'America/Bogota' });

export const makeMockResetResponse3 = () => ({
  id: 'est-1',
  name: 'Sede Norte',
  timezone: 'America/New_York',
});

export const makeInput9 = () => ({
  target: { value: 'Copa DST' },
});

export const makeInput10 = () => ({
  // En Nueva York el 14 de marzo de 2027 el reloj salta de 02:00 a 03:00.
  target: { value: '2027-03-14T02:30' },
});
