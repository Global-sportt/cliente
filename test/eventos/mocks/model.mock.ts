import { competitionFormDefaults } from '../../../src/eventos/model';

export const SPORTS = [
  { id: 'sport-futbol', code: 'futbol', name: 'Fútbol' },
  { id: 'sport-padel', code: 'padel', name: 'Pádel' },
];

export function baseValues() {
  return competitionFormDefaults({
    sports: SPORTS,
    sportId: SPORTS[0].id,
    currency: 'COP',
  });
}

export const makeValues = () => ({ ...baseValues(), name: 'Copa' });

export const makeValues2 = () => ({
  ...baseValues(),
  name: 'Copa Verano',
  fee: '50000',
  startsAt: '2027-01-10T09:00',
  endsAt: '2027-01-20T18:00',
});

export const makeCompetitionInputInput = () => ({
  extraVenueIds: [],
  currency: 'COP' as const,
});

export const makeCompetitionInputInput2 = () => ({
  extraVenueIds: ['est-2'],
  currency: 'COP' as const,
});

export const makeCompetitionInputInput3 = () => ({
  ...baseValues(),
  name: 'Copa',
  startsAt: '2027-02-10T09:00',
  endsAt: '2027-02-01T09:00',
});

export const makeCompetitionInputInput4 = () => ({ extraVenueIds: [], currency: 'COP' as const });

export const makeCompetitionInputInput5 = () => ({
  ...baseValues(),
  name: 'Copa',
  startsAt: '2027-02-01T09:00',
  registrationClosesAt: '2027-02-02T09:00',
});

export const makeCompetitionInputInput6 = () => ({ ...baseValues(), name: 'ab', sportId: '', duration: '2', phases: ' ' });

export const mockId = 'c1';

export const mockEstablishmentId = 'est-1';

export const makeTiebreakCriteria = () => (['puntos']);

export const makePhases = () => (['Partido único']);

export const mockRegistrationClosesAt = '2027-01-01T12:00:00.000Z';

export const mockCreatedAt = '2026-12-01T00:00:00.000Z';

export const makeCompetitionInputInput7 = () => ({
  ...baseValues(),
  name: 'Copa Bogotá',
  startsAt: '2027-02-01T09:00',
  registrationClosesAt: '2027-01-20T20:00',
});

export const makeCompetitionInputInput8 = () => ({ extraVenueIds: [], currency: 'COP' as const, timeZone: 'America/Bogota' as const });

export const mockLocalInputToIso = '2027-02-01T09:00';

export const makeCompetitionInputInput9 = () => ({ ...baseValues(), name: 'Copa DST', startsAt: '2027-03-14T02:30' });

export const makeCompetitionInputInput10 = () => ({ extraVenueIds: [], currency: 'COP' as const, timeZone: 'America/New_York' as const });

export const mockLocalInputToIso2 = '2027-03-14T02:30';

export const makeCompetitionInputInput11 = () => ({ ...baseValues(), name: 'Copa DST', startsAt: '2027-03-14T99:99' });

export const mockId2 = 'c9';

export const makePhases2 = () => (['grupos']);

export const mockStartsAt = '2027-02-01T14:00:00.000Z';

export const mockBlockRange = '2027-03-05';

export const mockBlockRange2 = '2027-02-31';

export const makeBlockInputInput = () => ({
  matchId: '',
  establishmentId: '',
  spaceId: '',
  date: '',
  startsAt: '10:00',
  endsAt: '11:00',
});

export const makeBlockInputInput2 = () => ({
  matchId: 'match-1',
  establishmentId: 'est-2',
  spaceId: 'space-9',
  date: '2027-03-05',
  startsAt: '10:00',
  endsAt: '11:30',
});

export const makeConflictMessage = () => ({
  spaceId: 'space-9',
  startsAt: '2027-03-05T10:00:00.000Z',
  endsAt: '2027-03-05T11:00:00.000Z',
  occupiedBy: 'match' as const,
  occupyingBookingId: 'bk-1',
  occupyingMatchId: 'match-2',
  occupyingStartsAt: '2027-03-05T10:00:00.000Z',
  occupyingEndsAt: '2027-03-05T11:30:00.000Z',
  occupyingPublicCode: 'EV123',
});

export const mockFormatBlockRange = '2027-03-05T10:00:00.000Z';

export const mockFormatBlockRange2 = '2027-03-05T11:30:00.000Z';

export const sampleData = {
  futbol: 'futbol',
  padel: 'padel',
  ajedrez: 'ajedrez',
  partido: 'partido',
  torneo: 'torneo',
  currencyCOP: 'COP',
  currencyUSD: 'USD',
  amountInput: '50000',
  formatEventFeeValue: 5000,
  nope: 'nope',
  amountWithPoint: '50.000',
  amountWithComma: '50,000',
  emptyText: '',
  amountWithPoint2: '12.5',
  amountWithComma2: '50,25',
  amountWithPoint3: '1.234',
  name: 'Copa Interna',
  fee: '0',
  name2: 'Máster',
  status: 'published',
  americaBogota: 'America/Bogota',
  americaNewYork: 'America/New_York',
  name3: 'Copa',
  status2: 'draft',
  time: '10:00',
  time2: '11:30',
  time3: '11:00',
  time4: '24:00',
  time5: '25:00',
} as const;
