import type { AuthSession } from '../../../src/api/types';
import { PREVIEW_USER } from '../../../src/auth/routePreview';

const owner = { id: 'e1', name: 'Cancha Norte', slug: 'cancha-norte', status: 'active', groups: ['owner'] };

const session: AuthSession = {
  accessToken: 'active-token',
  tokenType: 'Bearer',
  expiresIn: 900,
  accessTokenExpiresAt: '2026-12-11T00:00:00Z',
  user: PREVIEW_USER,
};

export const makeHttp200CsrfToken = () => ({ status: 200, data: { csrfToken: 'csrf' } });

export const makeHttp401Response = () => ({ status: 401 });

export const makeHttp200Session = () => ({ status: 200, data: session });

export const makeSetQueryData = () => (['private']);

export const makeFromAddVenue = () => ({ fromAddVenue: true });

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeHttp200Response = () => ({ status: 200, data: [owner] });

export const makeCases = () => ([401, 403]);

export const makeAccountSuspendedError = () => ({ code: 'ACCOUNT_SUSPENDED' as const });

export const makeRespond = () => ({ rejectRefresh: true });

export const makeRememberPermissions = () => ({
  version: 'test',
  establishmentId: null,
  role: 'owner' as const,
  membershipStatus: 'active' as const,
  isPlatformAdmin: false,
  permissions: {},
});

export const makeHttp403Response = () => ({ status: 403 });

export const makeHttp200Response2 = () => ({ status: 200, data: [] });

export const makeHttp200Response3 = () => ({ status: 200, data: [{ ...owner, groups: ['player'] }] });

export const makeOnboardingInput = () => ({ from: '/panel/reservas' });

export const makeCases2 = () => (['/panel/reservas', '/p%61nel/reservas?origen=correo']);

export const makeRespond2 = () => ({ masterStatus: 200 });

export const makeHttp500Response = () => ({ status: 500 });

export const makeRespond3 = () => ({ masterStatus: 503 });

export const makeOnboardingInput2 = () => ({ from: '/PANEL/reservas' });

export const makeCases3 = () => (['/panel/e1/espacios', '/panel/e1/recaudo', '/p%61nel/e1/espacios//']);

export const makeRespond4 = () => ({ masterStatus: 403 });

export const makeCases4 = () => (['/cuenta', '/cuenta?origen=correo', '/CUENTA/?origen=correo', '/cuenta//?origen=correo']);

export const makeCases5 = () => (['/eventos-publicos', '/eventos-publicos/ev-1?utm=correo']);

export const makeCases6 = () => (['//evil.test/panel', '/..//evil.test', '/\\evil.test/panel']);

export const sampleData = {
  loginRoute: '/login',
} as const;
