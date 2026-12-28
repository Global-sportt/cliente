export const session = {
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

export const makeEconnabortedError = () => ({ noConfig: true, code: 'ECONNABORTED' as const });

export const makeResponseError = () => ({ noConfig: true });

export const makeInvalidError = () => ({
  status: 422,
  data: { code: 'INVALID' as const, message: 'Datos inválidos', trace_id: 'trace-1' },
});

export const makeHttp503Response = () => ({ status: 503, statusText: 'Servicio caído' });

export const makeHttp401Response = () => ({ status: 401, noConfig: true });

export const makeHttp200Session = () => ({ status: 200, data: session });

export const makeHttp200Ok = () => ({ status: 200, data: { ok: true } });

export const makeHttp401Response2 = () => ({ status: 401 });

export const makeHttp401Response3 = () => ({ status: 401, url: '/auth/login', method: 'post' as const });

export const makeHttp401Response4 = () => ({ status: 401, skipAuthRefresh: true });

export const makeAccountSuspendedError = () => ({
  status: 403,
  data: { code: 'ACCOUNT_SUSPENDED' as const, message: 'Cuenta suspendida' },
});

export const makeHttp200CsrfToken = () => ({ status: 200, data: { csrfToken: 'fresh-csrf' } });

export const makeHttp200Saved = () => ({ status: 200, data: { saved: true } });

export const makeCsrfTokenInvalidError = () => ({
  status: 403,
  method: 'post' as const,
  data: { code: 'CSRF_TOKEN_INVALID' as const, message: 'CSRF vencido' },
});

export const makeCsrfTokenInvalidError2 = () => ({
  status: 403,
  method: 'get' as const,
  data: { code: 'CSRF_TOKEN_INVALID' as const, message: 'CSRF vencido' },
});

export const makeCsrfTokenInvalidError3 = () => ({
  status: 403,
  method: 'post' as const,
  skipCsrfRetry: true,
  data: { code: 'CSRF_TOKEN_INVALID' as const, message: 'CSRF vencido' },
});

export const makeHttp200CsrfToken2 = () => ({ status: 200, data: { csrfToken: 'forced' } });

export const makeCsrfTokenInvalidError4 = () => ({
  status: 403,
  code: 'CSRF_TOKEN_INVALID' as const,
  message: 'CSRF vencido',
});

export const makeHttp200CsrfToken3 = () => ({ status: 200, data: { csrfToken: 'fresh' } });

export const makeUnauthenticatedError = () => ({ status: 401, code: 'UNAUTHENTICATED' as const, message: 'Sin sesión' });

export const makeInternalError = () => ({ status: 500, code: 'INTERNAL' as const, message: 'Falla' });

export const makeHttp204Null = () => ({ status: 204, data: null });

export const sampleData = {
  noopRoute: '/noop',
} as const;
