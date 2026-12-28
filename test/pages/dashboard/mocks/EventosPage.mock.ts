import type { Competition } from '../../../../src/api/eventos';

export const competition: Competition = {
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
  tiebreakCriteria: ['puntos'],
  matchDurationMinutes: 90,
  phases: ['grupos'],
  prize: null,
  rules: null,
  registrationClosesAt: '2027-01-05T12:00:00.000Z',
  startsAt: null,
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

export const makeCases = () => (['/panel/eventos']);

export const makeVenue = () => ({
  establishmentId: 'est-1',
  venue: { id: 'est-1', name: 'Sede Norte' },
  venues: [{ id: 'est-1', name: 'Sede Norte' }],
  currency: 'COP' as const,
  timeZone: 'America/Bogota' as const,
  today: '2026-12-13',
});

export const makeSnapshot = () => ({ establishmentId: 'est-1', plan: { id: 'basic', name: 'Básico' }, capabilities: ['eventos.gestionar'] });

export const makeSports = () => ({
  data: [{ id: 'sport-1', code: 'futbol' as const, name: 'Fútbol' }],
});

export const makeSnapshot2 = () => ({ establishmentId: 'est-1', plan: { id: 'free', name: 'Gratuito' }, capabilities: [] });
