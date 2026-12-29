import { type TransportHandler } from '../../api/mocks/testTransport.mock';

export const owner = {
  venues: [
    { id: 'e1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['owner'] },
  ],
  spacesStatusByVenue: { e1: 'ready' },
  courts: [],
  courtCount: 0,
};

export const serveApi: TransportHandler = (config) => {
  const url = config.url ?? '';
  if (url.endsWith('/bookings')) {
    return { status: 200, data: { items: [], nextCursor: null, hasMore: false } };
  }
  if (url.endsWith('/day-closes')) return { status: 200, data: [] };
  if (url.endsWith('/customers') || url.endsWith('/memberships')) {
    return { status: 200, data: [] };
  }
  if (url.endsWith('/establishments/e1')) {
    return {
      status: 200,
      data: { id: 'e1', name: 'Sede Norte', timezone: 'America/Bogota', currency: 'COP' },
    };
  }
  return { status: 200, data: null };
};

export const sessionPayload = {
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

export const makeForbiddenError = () => ({ status: 403, data: { status: 403, code: 'FORBIDDEN' as const, message: 'sin permiso' } });

export const makeHttp200CsrfToken = () => ({ status: 200, data: { csrfToken: 'csrf-1' } });

export const makeHttp200SessionPayload = () => ({ status: 200, data: sessionPayload });

export const makeUnauthenticatedError = () => ({ status: 401, data: { status: 401, code: 'UNAUTHENTICATED' as const, message: 'vencida' } });

export const makeHttp200Response = () => ({ status: 200, data: [] });

export const makeUnauthenticatedError2 = () => ({ status: 401, data: { status: 401, code: 'UNAUTHENTICATED' as const, message: 'sin token' } });

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeTimeoutError = () => ({ error: 'timeout' as const });
