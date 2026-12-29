import type { CompetitionSummary } from '../../../../src/api/eventos';

export const detail: CompetitionSummary = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: { id: 'sport-1', code: 'futbol', name: 'Fútbol' },
  name: 'Copa de Verano',
  modality: 'teams',
  status: 'published',
  visibility: 'public',
  venues: [{ establishmentId: 'est-1', name: 'Sede Norte', slug: 'norte', isPrimary: true }],
  registrationFeeMinor: '50000',
  currency: 'COP',
  tiebreakCriteria: ['puntos', 'goles_favor'],
  matchDurationMinutes: 90,
  phases: ['grupos', 'final'],
  prize: 'Trofeo',
  rules: 'Cinco jugadores por equipo.',
  registrationClosesAt: '2027-01-05T12:00:00.000Z',
  startsAt: '2027-01-10T12:00:00.000Z',
  endsAt: '2027-01-20T12:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  teamsCount: 4,
  registrationsCount: 4,
  matchesCount: 2,
};

export const makeCases = () => (['/panel/eventos/c1']);

export const makeVenue = () => ({
  establishmentId: 'est-1',
  venue: { id: 'est-1', name: 'Sede Norte' },
  venues: [{ id: 'est-1', name: 'Sede Norte' }],
  currency: 'COP' as const,
  timeZone: 'America/Bogota' as const,
});

export const makeSnapshot = () => ({ establishmentId: 'est-1', plan: { id: 'basic', name: 'Básico' }, capabilities: ['eventos.gestionar'] });

export const makeSports = () => ({ data: [{ id: 'sport-1', code: 'futbol' as const, name: 'Fútbol' }] });

export const makeSnapshot2 = () => ({ establishmentId: 'est-1', plan: { id: 'free', name: 'Gratuito' }, capabilities: [] });
