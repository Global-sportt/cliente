import type { PermissionsSnapshot } from '../../../src/api/permissions';
import type { AuthSession } from '../../../src/api/types';
import { PREVIEW_USER } from '../../../src/auth/routePreview';

export const from = '/panel/e1/espacios?vista=detalle';

const snapshot: PermissionsSnapshot = {
  version: 'venue-permissions',
  establishmentId: 'e1',
  role: 'player',
  membershipStatus: 'active',
  isPlatformAdmin: false,
  permissions: { 'space:read': 'establishment' },
};

export const session: AuthSession = {
  accessToken: 'initial',
  tokenType: 'Bearer',
  expiresIn: 900,
  accessTokenExpiresAt: '2026-12-11T00:00:00Z',
  user: PREVIEW_USER,
};

export const makeHttp200CsrfToken = () => ({ status: 200, data: { csrfToken: 'csrf' } });

export const makeHttp200Response = () => ({ status: 200, data: { ...session, accessToken: 'signed-in-again' } });

export const makeHttp200Google = () => ({ status: 200, data: { google: false } });

export const makeSetQueryData = () => (['private']);

export const makeRememberPermissions = () => ({ ...snapshot, version: 'private-cache', establishmentId: null });

export const makeHttp200Snapshot = () => ({ status: 200, data: snapshot });

export const makeHttp401Response = () => ({ status: 401 });

export const makeCorreoElectronicoInput = () => ({ target: { value: 'player@example.test' } });

export const makeContrasenaInput = () => ({ target: { value: 'una-clave-de-prueba' } });

export const makeForbiddenError = () => ({
  status: 403,
  data: { code: 'FORBIDDEN' as const, message: 'Acceso denegado a esta sede.' },
});
