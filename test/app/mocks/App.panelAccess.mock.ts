import type { AuthSession } from '../../../src/api/types';
import { PREVIEW_USER } from '../../../src/auth/routePreview';

export const venue = {
  id: 'e1',
  name: 'Sede Norte',
  slug: 'sede-norte',
  status: 'active',
  groups: ['owner'],
};

const session: AuthSession = {
  accessToken: 'initial',
  tokenType: 'Bearer',
  expiresIn: 900,
  accessTokenExpiresAt: '2026-12-11T00:00:00Z',
  user: PREVIEW_USER,
};

const capabilitiesWith = (...codes: string[]) => ({
  establishmentId: 'e1',
  plan: { id: 'premium', name: 'Premium' },
  permissions: {},
  capabilities: codes,
});

export const makeHttp200CsrfToken = () => ({ status: 200, data: { csrfToken: 'csrf' } });

export const makeHttp200Session = () => ({ status: 200, data: session });

export const makeHttp401Response = () => ({ status: 401 });

export const makeHttp200Google = () => ({ status: 200, data: { google: false } });

export const mockEstablishmentId = 'e1';

export const makeHttp200Response = () => ({ status: 200, data: [] });

export const makeHttp404Response = () => ({ status: 404 });

export const makeHttp200Response2 = () => ({
    status: 200,
    data: [{ id: 'u-master', email: 'maestra@test', displayName: 'Maestra' }],
  });

export const makeForbiddenError = () => ({ status: 403, data: { code: 'FORBIDDEN' as const, message: 'Solo el maestro.' } });

export const makePermissions = () => ({ 'establishment:read': 'establishment', 'eventos:read': 'establishment' });

export const makeHttp200CapabilitiesWith = () => ({ status: 200, data: capabilitiesWith('eventos.gestionar', 'noticias.crear') });

export const mockRenderAt = '/panel/eventos';

export const makeHttp200CapabilitiesWith2 = () => ({ status: 200, data: capabilitiesWith('noticias.crear') });

export const makePermissions2 = () => ({ 'establishment:read': 'establishment' });

export const makeHttp200CapabilitiesWith3 = () => ({ status: 200, data: capabilitiesWith() });

export const mockRenderAt2 = '/panel/eventos/c1';

export const makeHttp200CapabilitiesWith4 = () => ({ status: 200, data: capabilitiesWith('eventos.gestionar') });

export const mockRenderAt3 = '/panel/noticias';

export const makeNotFoundError = () => ({ status: 404, data: { code: 'NOT_FOUND' as const } });

export const makeInternalError = () => ({
  status: 500,
  data: { code: 'INTERNAL' as const, message: 'No disponible' },
});

export const makeInternalError2 = () => ({ status: 500, data: { code: 'INTERNAL' as const } });

export const makeHttp200CapabilitiesWith5 = () => ({
  status: 200,
  data: capabilitiesWith('eventos.gestionar', 'noticias.crear'),
});

export const mockRenderAt4 = '/panel/contrasenas';

export const makeCases = () => ([
  ['404', 404],
  ['500', 500],
] as const);

export const makePermissions3 = () => ({
  'establishment:read': 'platform',
  'news:create': 'platform',
});

export const makeNoPlanError = () => ({ code: 'NO_PLAN' as const });

export const mockRenderAt5 = '/cuenta';

export const mockRenderAt6 = '/cuenta/reservas';

export const mockRenderAt7 = '/panel/admin/planes';

export const mockRenderAt8 = '/panel/seccion-inexistente';

export const sampleData = {
  role: 'owner',
  membershipStatus: 'active',
} as const;
