const court = (id: string, name: string, active: boolean, href?: string) => ({
  id,
  establishmentId: 'est-1',
  name,
  status: active ? 'active' : 'inactive',
  image: 'cancha.jpg',
  sport: 'padel',
  href,
});

export const makeCases = () => (['/panel']);

export const makeCurrent = () => ({
  courts: [
    court('c1', 'Cancha Norte', true, '/panel/est-1/espacios'),
    court('c2', 'Cancha Sur', false),
  ],
  courtsStatus: 'ready',
  venue: { id: 'est-1', name: 'Sede Norte' },
  venues: [
    { id: 'est-1', name: 'Sede Norte' },
    { id: 'est-2', name: 'Sede Sur' },
  ],
});

export const makeCurrent2 = () => ({ courts: [], courtsStatus: 'loading', venue: null, venues: [] });

export const makeCurrent3 = () => ({ courts: [], courtsStatus: 'error', venue: null, venues: [] });

export const makeCurrent4 = () => ({ courts: [], courtsStatus: 'ready', venue: null, venues: [] });

export const makeCurrent5 = () => ({
  pending: false,
  hasVenues: true,
  venues: [
    {
      id: 'est-1',
      name: 'Sede Norte',
      slug: 'norte',
      active: true,
      href: '/panel/est-1/espacios',
      city: 'Barranquilla',
      courts: 3,
      reservations: 12,
      pending: false,
      failed: false,
    },
  ],
});

export const makeCurrent6 = () => ({ pending: true, hasVenues: false, venues: [] });

export const makeCurrent7 = () => ({ pending: false, hasVenues: false, venues: [] });

export const makeActiveCurrent = () => ({
  venues: [
    { id: 'est-2', name: 'Sede Sur', groups: ['staff'] },
    { id: 'est-1', name: 'Sede Norte', groups: ['owner'] },
  ],
  establishmentId: 'est-1',
  detailPending: false,
  detailError: null,
  detail: {
    id: 'est-1',
    name: 'Sede Norte',
    slug: 'sede-norte',
    timezone: 'America/Bogota',
    currency: 'COP' as const,
    status: 'active' as const,
    logoUrl: 'https://cdn.example.com/est-1/logo.png',
    bannerUrl: null,
    primaryColor: '#082b55',
    secondaryColor: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
});

export const makeChangePasswordResponse = () => ({ message: 'Contraseña cambiada' });

export const makeVenues = () => ([
  { id: 'est-2', name: 'Sede Sur', groups: ['owner'] },
  { id: 'est-1', name: 'Sede Norte', groups: ['staff'] },
]);

export const makeCurrent8 = () => ({
  venues: [],
  establishmentId: null,
  detail: undefined,
  detailPending: true,
  detailError: null,
});

export const mockEstablishmentId = 'est-1';

export const makeCurrent9 = () => ({
  venues: [],
  establishmentId: null,
  detail: undefined,
  detailPending: false,
  detailError: null,
});

export const mockFill = 'actual-123';

export const mockFill2 = 'corta';

export const mockFill3 = 'frase-segura-123';

export const mockFill4 = 'frase-segura-124';

export const makeInvalidPasswordError = () => ({
  status: 400,
  code: 'INVALID_PASSWORD' as const,
  message: 'La contraseña actual no es correcta',
});

export const mockFill5 = 'mala';
