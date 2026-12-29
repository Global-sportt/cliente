import type { AuthSession } from '../../../src/api/types';
import { PREVIEW_USER } from '../../../src/auth/routePreview';

export const OWNER = {
  ...PREVIEW_USER,
  id: 'u-alta',
  email: 'camila@example.com',
  displayName: 'Camila Ríos',
};

function session(userId = OWNER.id): AuthSession {
  return {
    accessToken: 'token-alta',
    tokenType: 'Bearer',
    expiresIn: 900,
    accessTokenExpiresAt: '2026-12-13T00:00:00Z',
    user: { ...OWNER, id: userId },
  };
}

export const makeHttp204Response = () => ({ status: 204 });

export const makeHttp200Session = () => ({ status: 200, data: session() });

export const mockEmail = 'camila@example.com';

export const mockPassword = 'frase-segura-2026';

export const makeHttp200Session2 = () => ({ status: 200, data: session('u-manual') });

export const mockEmail2 = 'ana@example.com';
