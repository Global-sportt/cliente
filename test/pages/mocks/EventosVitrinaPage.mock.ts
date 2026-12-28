import type { Competition } from '../../../src/api/eventos';

export const publicEvent: Competition = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: { id: 's1', code: 'futbol', name: 'Fútbol' },
  name: 'Copa Abierta',
  modality: 'teams',
  status: 'published',
  visibility: 'public',
  venues: [{ establishmentId: 'est-1', name: 'Sede Norte', slug: 'norte', isPrimary: true }],
  registrationFeeMinor: '50000',
  currency: 'COP',
  tiebreakCriteria: [],
  matchDurationMinutes: 90,
  phases: ['grupos'],
  prize: 'Trofeo',
  rules: null,
  registrationClosesAt: '2027-01-05T12:00:00.000Z',
  startsAt: '2027-01-10T12:00:00.000Z',
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

export const makeCases = () => (['/eventos']);

export const makeContext = () => ({
  establishmentId: 'est-1',
  venues: [{ id: 'est-1', name: 'Sede Norte', slug: 'norte' }],
  timeZone: 'America/Bogota' as const,
});

export const makeSports = () => ({ data: [{ id: 's1', code: 'futbol' as const, name: 'Fútbol' }] });

export const makeMockResetResponse = () => ({
  name: 'Sede Norte',
  slug: 'norte',
  timezone: 'America/Bogota',
  currency: 'COP' as const,
  address: null,
  city: 'Bogotá',
  contactPhone: null,
  contactEmail: null,
  cancellationPolicy: null,
  usagePolicy: null,
  rules: null,
});

export const makeDraftSample = () => ([
  publicEvent,
  { ...publicEvent, id: 'c2', name: 'Copa Privada', visibility: 'private' as const },
  { ...publicEvent, id: 'c3', name: 'Copa Borrador', status: 'draft' as const },
]);
