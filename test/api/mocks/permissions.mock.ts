export const makeHttp200Version = () => ({
  status: 200,
  data: {
    version: 'v1',
    establishmentId: 'e1',
    membershipStatus: 'active' as const,
    permissions: { 'venue:read': 'establishment' },
  },
});

export const mockFetchPermissions = 'e1';

export const makeHttp200Version2 = () => ({
  status: 200,
  data: {
    version: 'v2',
    establishmentId: 'e1',
    role: 'owner' as const,
    membershipStatus: 'active' as const,
    isPlatformAdmin: false,
    permissions: { 'venue:read': 'establishment' },
  },
});

export const makeCases = () => ([
  ['cadena "false"', 'false'],
  ['cadena "true"', 'true'],
  ['número 1', 1],
  ['null', null],
  ['campo ausente', undefined],
] as const);

export const makeVersionAndEstablishmentId = () => ({
  version: 'v2',
  establishmentId: 'e1',
  role: 'owner' as const,
  membershipStatus: 'active' as const,
  permissions: { 'venue:read': 'establishment' },
});

export const makeHttp200Version3 = () => ({
  status: 200,
  data: {
    version: 'v3',
    establishmentId: null,
    role: 'superuser' as const,
    membershipStatus: null,
    isPlatformAdmin: true,
    permissions: {},
  },
});

export const makeHttp200Version4 = () => ({
  status: 200,
  data: {
    version: 'v1',
    establishmentId: null,
    membershipStatus: 'active' as const,
    permissions: { 'venue:read': 'own' },
  },
});

export const makeHttp200Version5 = () => ({
  status: 200,
  data: {
    version: 'v1',
    establishmentId: 'other',
    membershipStatus: 'active' as const,
    permissions: {},
  },
});
