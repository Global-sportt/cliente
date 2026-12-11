/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type ErrorHandler = (error: unknown) => Promise<unknown>;

const state = vi.hoisted(() => ({
  httpRequest: vi.fn(),
  httpGet: vi.fn(),
  httpPost: vi.fn(),
  errorHandler: null as ErrorHandler | null,
}));

vi.mock('axios', () => {
  const instance = {
    request: state.httpRequest,
    get: state.httpGet,
    post: state.httpPost,
    interceptors: {
      request: { use: vi.fn() },
      response: {
        use: (_ok: unknown, error: ErrorHandler) => {
          state.errorHandler = error;
        },
      },
    },
    defaults: { headers: { common: {} } },
  };
  return {
    default: { create: vi.fn(() => instance) },
    AxiosError: class AxiosError extends Error {
      response?: { status: number; data: unknown; statusText?: string };
      config?: unknown;
      code?: string;
    },
  };
});

import { ApiError, ensureCsrf, refreshSession, request } from './client';

function responseError(overrides: {
  status?: number;
  data?: unknown;
  statusText?: string;
  code?: string;
  url?: string;
  method?: string;
  skipAuthRefresh?: boolean;
  skipCsrfRetry?: boolean;
  noConfig?: boolean;
}) {
  return {
    response:
      overrides.status === undefined
        ? undefined
        : {
            status: overrides.status,
            data: overrides.data,
            statusText: overrides.statusText,
          },
    config: overrides.noConfig
      ? undefined
      : {
          url: overrides.url ?? '/establishments/est-1',
          method: overrides.method ?? 'get',
          skipAuthRefresh: overrides.skipAuthRefresh,
          skipCsrfRetry: overrides.skipCsrfRetry,
          headers: { set: vi.fn(), has: () => false },
        },
    code: overrides.code,
  };
}

function runHandler(error: unknown) {
  if (!state.errorHandler) throw new Error('El interceptor no se registró');
  return state.errorHandler(error);
}

const session = {
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  user: {
    id: 'u1',
    email: 'ana@mock.test',
    displayName: 'Ana',
    emailVerified: true,
    avatarUrl: null,
    locale: 'es-CO',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
};

describe('interceptor de respuestas de client', () => {
  beforeEach(() => {
    state.httpRequest.mockReset();
    state.httpGet.mockReset();
    state.httpPost.mockReset();
    document.cookie = 'reservas_csrf=csrf-1';
  });

  afterEach(() => {
    document.cookie = 'reservas_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });

  it('traduce timeout y fallo de red a ApiError sin respuesta', async () => {
    const timeout = runHandler(responseError({ noConfig: true, code: 'ECONNABORTED' })) as Promise<never>;
    await expect(timeout).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
      message: 'La solicitud tardó demasiado. Intenta de nuevo.',
    });

    const network = runHandler(responseError({ noConfig: true })) as Promise<never>;
    await expect(network).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });

  it('convierte una respuesta de error en ApiError con el problema del cuerpo', async () => {
    await expect(
      runHandler(
        responseError({
          status: 422,
          data: { code: 'INVALID', message: 'Datos inválidos', trace_id: 'trace-1' },
        }),
      ),
    ).rejects.toMatchObject({
      status: 422,
      code: 'INVALID',
      message: 'Datos inválidos',
      problem: { trace_id: 'trace-1' },
    });

    await expect(
      runHandler(responseError({ status: 503, statusText: 'Servicio caído' })),
    ).rejects.toMatchObject({
      status: 503,
      message: 'Servicio caído',
    });
  });

  it('sin config no intenta refrescar', async () => {
    await expect(
      runHandler(responseError({ status: 401, noConfig: true })),
    ).rejects.toBeInstanceOf(ApiError);
    expect(state.httpPost).not.toHaveBeenCalled();
  });

  it('renueva la sesión una vez tras un 401 y reintenta la petición', async () => {
    state.httpPost.mockResolvedValue({ status: 200, data: session });
    state.httpRequest.mockResolvedValue({ status: 200, data: { ok: true } });

    await expect(runHandler(responseError({ status: 401 }))).resolves.toEqual({
      status: 200,
      data: { ok: true },
    });

    expect(state.httpPost).toHaveBeenCalledWith(
      '/auth/refresh',
      {},
      expect.objectContaining({ skipAuthRefresh: true }),
    );
    expect(state.httpRequest).toHaveBeenCalledWith(
      expect.objectContaining({ _retry: true, url: '/establishments/est-1' }),
    );
  });

  it('no refresca rutas de autenticación ni peticiones marcadas', async () => {
    await expect(
      runHandler(responseError({ status: 401, url: '/auth/login', method: 'post' })),
    ).rejects.toMatchObject({ status: 401 });
    expect(state.httpPost).not.toHaveBeenCalled();

    await expect(
      runHandler(responseError({ status: 401, skipAuthRefresh: true })),
    ).rejects.toMatchObject({ status: 401 });
    expect(state.httpPost).not.toHaveBeenCalled();
  });

  it('cierra la sesión local ante una cuenta suspendida', async () => {
    await expect(
      runHandler(
        responseError({
          status: 403,
          data: { code: 'ACCOUNT_SUSPENDED', message: 'Cuenta suspendida' },
        }),
      ),
    ).rejects.toMatchObject({ code: 'ACCOUNT_SUSPENDED' });
    expect(state.httpPost).not.toHaveBeenCalled();
  });

  it('renueva el CSRF y reintenta un POST', async () => {
    state.httpGet.mockResolvedValue({ status: 200, data: { csrfToken: 'fresh-csrf' } });
    state.httpRequest.mockResolvedValue({ status: 200, data: { saved: true } });

    await expect(
      runHandler(
        responseError({
          status: 403,
          method: 'post',
          data: { code: 'CSRF_TOKEN_INVALID', message: 'CSRF vencido' },
        }),
      ),
    ).resolves.toEqual({ status: 200, data: { saved: true } });

    expect(state.httpGet).toHaveBeenCalledWith(
      '/auth/csrf',
      expect.objectContaining({ skipAuthRefresh: true, skipCsrfRetry: true }),
    );
    expect(state.httpRequest).toHaveBeenCalledWith(
      expect.objectContaining({ _csrfRetried: true }),
    );
  });

  it('no reintenta CSRF en métodos seguros ni con el flag apagado', async () => {
    await expect(
      runHandler(
        responseError({
          status: 403,
          method: 'get',
          data: { code: 'CSRF_TOKEN_INVALID', message: 'CSRF vencido' },
        }),
      ),
    ).rejects.toMatchObject({ code: 'CSRF_TOKEN_INVALID' });
    expect(state.httpGet).not.toHaveBeenCalled();

    await expect(
      runHandler(
        responseError({
          status: 403,
          method: 'post',
          skipCsrfRetry: true,
          data: { code: 'CSRF_TOKEN_INVALID', message: 'CSRF vencido' },
        }),
      ),
    ).rejects.toMatchObject({ code: 'CSRF_TOKEN_INVALID' });
  });
});

describe('refreshSession y ensureCsrf', () => {
  beforeEach(() => {
    state.httpRequest.mockReset();
    state.httpGet.mockReset();
    state.httpPost.mockReset();
    document.cookie = 'reservas_csrf=csrf-1';
  });

  it('reutiliza el CSRF de la cookie sin pedirlo', async () => {
    await expect(ensureCsrf()).resolves.toBe('csrf-1');
    expect(state.httpGet).not.toHaveBeenCalled();
  });

  it('pide un CSRF nuevo cuando se fuerza', async () => {
    state.httpGet.mockResolvedValue({ status: 200, data: { csrfToken: 'forced' } });

    await expect(ensureCsrf(true)).resolves.toBe('forced');
    expect(state.httpGet).toHaveBeenCalledWith(
      '/auth/csrf',
      expect.objectContaining({ skipAuthRefresh: true }),
    );
  });

  it('aplica la sesión renovada', async () => {
    state.httpPost.mockResolvedValue({ status: 200, data: session });

    await expect(refreshSession()).resolves.toEqual(session);
    expect(state.httpPost).toHaveBeenCalledWith(
      '/auth/refresh',
      {},
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf-1' }),
      }),
    );
  });

  it('reintenta el refresh cuando el CSRF estaba vencido', async () => {
    state.httpPost
      .mockRejectedValueOnce(
        new ApiError(403, {
          status: 403,
          code: 'CSRF_TOKEN_INVALID',
          message: 'CSRF vencido',
        }),
      )
      .mockResolvedValueOnce({ status: 200, data: session });
    state.httpGet.mockResolvedValue({ status: 200, data: { csrfToken: 'fresh' } });

    await expect(refreshSession()).resolves.toEqual(session);
    expect(state.httpGet).toHaveBeenCalledWith(
      '/auth/csrf',
      expect.objectContaining({ skipCsrfRetry: true }),
    );
    expect(state.httpPost).toHaveBeenCalledTimes(2);
  });

  it('devuelve null y cierra la sesión si el refresh falla con 401', async () => {
    state.httpPost.mockRejectedValue(
      new ApiError(401, { status: 401, code: 'UNAUTHENTICATED', message: 'Sin sesión' }),
    );

    await expect(refreshSession()).resolves.toBeNull();
  });

  it('propaga el fallo temporal del refresh', async () => {
    state.httpPost.mockRejectedValue(
      new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Falla' }),
    );

    await expect(refreshSession()).rejects.toMatchObject({ status: 500, code: 'INTERNAL' });
  });
});

describe('request con 204', () => {
  it('devuelve undefined en 204', async () => {
    state.httpRequest.mockResolvedValue({ status: 204, data: null });
    await expect(request('/noop')).resolves.toBeUndefined();
  });
});
