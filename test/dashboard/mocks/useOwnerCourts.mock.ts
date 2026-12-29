const VENUES = [
  { id: 'est-ok', name: 'Sede OK', slug: 'ok', status: 'active', groups: ['owner'] },
  { id: 'est-bad', name: 'Sede rota', slug: 'rota', status: 'active', groups: ['owner'] },
];

const SPACE = {
  id: 'court-1',
  name: 'Cancha 1',
  slug: 'cancha-1',
  sport: 'futbol',
  slotMinutes: 60,
  bufferMinutes: 0,
  basePriceMinor: '90000',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  operatingHours: [],
};

export const makeHttp200VENUES = () => ({ status: 200, data: VENUES });

export const makeHttp200Response = () => ({ status: 200, data: [SPACE] });

export const makeForbiddenError = () => ({
  status: 403,
  data: { status: 403, code: 'FORBIDDEN' as const, message: 'Sin acceso' },
});

export const makeNotFoundError = () => ({ status: 404, data: { status: 404, code: 'NOT_FOUND' as const, message: 'No encontrado' } });

export const makeAuthenticatedUseAuthResponse = () => ({ status: 'authenticated' as const });

export const makeAnonymousUseAuthResponse = () => ({ status: 'anonymous' as const });
