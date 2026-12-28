import {
  mockId,
  mockAccessToken,
  makeHttp204Response,
  mockEmail,
  mockPassword,
} from './mocks/sessionScope.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, login, logout } from '../../src/api/client';
import { assertSessionScope, currentSessionScope } from '../../src/api/sessionScope';
import { installTransport } from './mocks/testTransport.mock';
import { PREVIEW_USER } from '../../src/auth/routePreview';

describe('marca de versión de la sesión', () => {
  let transport: ReturnType<typeof installTransport>;

  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(({ url }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: mockId }, accessToken: mockAccessToken },
        };
      }
      if (url === '/auth/logout') return makeHttp204Response();
      throw new Error(`Solicitud inesperada: ${url}`);
    });
  });

  afterEach(async () => {
    await logout();
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('acepta la misma versión vigente', () => {
    expect(() => assertSessionScope(currentSessionScope())).not.toThrow();
  });

  it('aborta con SESSION_CHANGED si la versión ya no es la misma', () => {
    const startedBy = currentSessionScope() + 1;

    let error: unknown = null;
    try {
      assertSessionScope(startedBy);
    } catch (thrown) {
      error = thrown;
    }

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(401);
    expect((error as ApiError).code).toBe('SESSION_CHANGED');
    expect((error as ApiError).message).toMatch(/sesión cambió/i);
  });

  it('cambia aunque se cierre y se vuelva a entrar con el mismo id', async () => {
    await login(mockEmail, mockPassword);
    const startedBy = currentSessionScope();

    await logout();
    await login(mockEmail, mockPassword);

    expect(() => assertSessionScope(startedBy)).toThrowError();
  });
});
