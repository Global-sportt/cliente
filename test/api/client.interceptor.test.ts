/** @vitest-environment jsdom */
import {
  sampleData,
  session,
  makeEconnabortedError,
  makeResponseError,
  makeInvalidError,
  makeHttp503Response,
  makeHttp401Response,
  makeHttp200Session,
  makeHttp200Ok,
  makeHttp401Response2,
  makeHttp401Response3,
  makeHttp401Response4,
  makeAccountSuspendedError,
  makeHttp200CsrfToken,
  makeHttp200Saved,
  makeCsrfTokenInvalidError,
  makeCsrfTokenInvalidError2,
  makeCsrfTokenInvalidError3,
  makeHttp200CsrfToken2,
  makeCsrfTokenInvalidError4,
  makeHttp200CsrfToken3,
  makeUnauthenticatedError,
  makeInternalError,
  makeHttp204Null,
} from './mocks/client.interceptor.mock';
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

import { ApiError, ensureCsrf, refreshSession, request } from '../../src/api/client';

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
    const timeout = runHandler(responseError(makeEconnabortedError())) as Promise<never>;
    await expect(timeout).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
      message: 'La solicitud tardó demasiado. Intenta de nuevo.',
    });

    const network = runHandler(responseError(makeResponseError())) as Promise<never>;
    await expect(network).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });

  it('convierte una respuesta de error en ApiError con el problema del cuerpo', async () => {
    await expect(
      runHandler(
        responseError(makeInvalidError()),
      ),
    ).rejects.toMatchObject({
      status: 422,
      code: 'INVALID',
      message: 'Datos inválidos',
      problem: { trace_id: 'trace-1' },
    });

    await expect(
      runHandler(responseError(makeHttp503Response())),
    ).rejects.toMatchObject({
      status: 503,
      message: 'Servicio caído',
    });
  });

  it('sin config no intenta refrescar', async () => {
    await expect(
      runHandler(responseError(makeHttp401Response())),
    ).rejects.toBeInstanceOf(ApiError);
    expect(state.httpPost).not.toHaveBeenCalled();
  });

  it('renueva la sesión una vez tras un 401 y reintenta la petición', async () => {
    state.httpPost.mockResolvedValue(makeHttp200Session());
    state.httpRequest.mockResolvedValue(makeHttp200Ok());

    await expect(runHandler(responseError(makeHttp401Response2()))).resolves.toEqual({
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
      runHandler(responseError(makeHttp401Response3())),
    ).rejects.toMatchObject({ status: 401 });
    expect(state.httpPost).not.toHaveBeenCalled();

    await expect(
      runHandler(responseError(makeHttp401Response4())),
    ).rejects.toMatchObject({ status: 401 });
    expect(state.httpPost).not.toHaveBeenCalled();
  });

  it('cierra la sesión local ante una cuenta suspendida', async () => {
    await expect(
      runHandler(
        responseError(makeAccountSuspendedError()),
      ),
    ).rejects.toMatchObject({ code: 'ACCOUNT_SUSPENDED' });
    expect(state.httpPost).not.toHaveBeenCalled();
  });

  it('renueva el CSRF y reintenta un POST', async () => {
    state.httpGet.mockResolvedValue(makeHttp200CsrfToken());
    state.httpRequest.mockResolvedValue(makeHttp200Saved());

    await expect(
      runHandler(
        responseError(makeCsrfTokenInvalidError()),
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
        responseError(makeCsrfTokenInvalidError2()),
      ),
    ).rejects.toMatchObject({ code: 'CSRF_TOKEN_INVALID' });
    expect(state.httpGet).not.toHaveBeenCalled();

    await expect(
      runHandler(
        responseError(makeCsrfTokenInvalidError3()),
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
    state.httpGet.mockResolvedValue(makeHttp200CsrfToken2());

    await expect(ensureCsrf(true)).resolves.toBe('forced');
    expect(state.httpGet).toHaveBeenCalledWith(
      '/auth/csrf',
      expect.objectContaining({ skipAuthRefresh: true }),
    );
  });

  it('aplica la sesión renovada', async () => {
    state.httpPost.mockResolvedValue(makeHttp200Session());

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
        new ApiError(403, makeCsrfTokenInvalidError4()),
      )
      .mockResolvedValueOnce(makeHttp200Session());
    state.httpGet.mockResolvedValue(makeHttp200CsrfToken3());

    await expect(refreshSession()).resolves.toEqual(session);
    expect(state.httpGet).toHaveBeenCalledWith(
      '/auth/csrf',
      expect.objectContaining({ skipCsrfRetry: true }),
    );
    expect(state.httpPost).toHaveBeenCalledTimes(2);
  });

  it('devuelve null y cierra la sesión si el refresh falla con 401', async () => {
    state.httpPost.mockRejectedValue(
      new ApiError(401, makeUnauthenticatedError()),
    );

    await expect(refreshSession()).resolves.toBeNull();
  });

  it('propaga el fallo temporal del refresh', async () => {
    state.httpPost.mockRejectedValue(
      new ApiError(500, makeInternalError()),
    );

    await expect(refreshSession()).rejects.toMatchObject({ status: 500, code: 'INTERNAL' });
  });
});

describe('request con 204', () => {
  it('devuelve undefined en 204', async () => {
    state.httpRequest.mockResolvedValue(makeHttp204Null());
    await expect(request(sampleData.noopRoute)).resolves.toBeUndefined();
  });
});
