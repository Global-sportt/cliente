const sessionPayload = {
  accessToken: 'token-de-prueba',
  tokenType: 'Bearer' as const,
  expiresIn: 3600,
  accessTokenExpiresAt: '2026-12-10T07:00:00.000Z',
  user: {
    id: 'user-1',
    email: 'ana@mock.test',
    status: 'active',
    emailVerified: true,
    displayName: 'Ana',
    avatarUrl: null,
    locale: 'es-CO',
    createdAt: new Date(0).toISOString(),
  },
};

const unauthenticated = {
  status: 401,
  code: 'UNAUTHENTICATED',
  message: 'La sesión venció.',
};

export const makeHttp200CsrfToken = () => ({ status: 200, data: { csrfToken: 'csrf-1' } });

export const makeHttp200SessionPayload = () => ({ status: 200, data: sessionPayload });

export const makeHttp401Unauthenticated = () => ({ status: 401, data: unauthenticated });

export const makeHttp200Null = () => ({ status: 200, data: null });

export const makeSetQueryData = () => (['bookings', 'est-1']);

export const makeSetQueryData2 = () => (['fila cacheada']);

export const makeRememberPermissions = () => ({
  version: 'v1',
  establishmentId: 'est-1',
  role: 'owner' as const,
  membershipStatus: 'active' as const,
  isPlatformAdmin: false,
  permissions: { 'report:read': 'establishment' as const },
});

export const mockReadPermissionsCache = 'est-1';

export const makeForbiddenError = () => ({
  status: 403,
  data: { status: 403, code: 'FORBIDDEN' as const, message: 'sin permiso' },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const sampleData = {
  establishmentsEst1Route: '/establishments/est-1',
} as const;
