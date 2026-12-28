const courts = [
  { id: 'c1', establishmentId: 'e1', name: 'Cancha 1', status: 'active', image: '', sport: 'padel' },
  { id: 'c2', establishmentId: 'e2', name: 'Cancha 2', status: 'active', image: '', sport: 'futbol' },
];

export const owner = {
  venues: [
    { id: 'e1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['owner'] },
    { id: 'e2', name: 'Sede Sur', slug: 'sur', status: 'active', groups: ['staff'] },
  ],
  spacesStatusByVenue: { e1: 'ready', e2: 'ready' },
  courts,
  courtCount: courts.length,
  canManage: true,
  owner: true,
  staff: true,
  venue: { id: 'e1', name: 'Sede Norte' },
  pendingEstablishments: false,
  establishmentsError: false,
  establishmentsStatus: null,
};

export const mockDate = '2026-03-01T02:00:00Z';

export const makeOwner = () => ({ ...owner, venues: [], courts: [], venue: null });

export const makeForbiddenError = () => ({ status: 403, code: 'FORBIDDEN' as const, message: 'sin permiso' });

export const sampleData = {
  timezone: 'America/Bogota',
  currency: 'COP',
} as const;
