import axios, {
  AxiosError,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import type {
  AuthProviders,
  AuthSession,
  ForgotPasswordResult,
  MessageResult,
  ProblemDetails,
  PublicUser,
  RegisterResult,
} from './types';

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL ?? '/api/v1'
).replace(/\/$/, '');

export const API_BASE_URL = API_BASE;

const CSRF_COOKIE = 'reservas_csrf';
const CSRF_HEADER = 'X-CSRF-Token';
const SAFE_METHODS = new Set(['get', 'head', 'options']);

/**
 * Rutas que no deben intentar renovar la sesión: si fallan con 401/403 el
 * problema es la credencial que se está enviando, no un access token vencido.
 */
const NON_REFRESHABLE_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/verify-email',
  '/auth/password/forgot',
  '/auth/password/reset',
  '/auth/csrf',
  '/auth/providers',
  '/auth/oauth',
];

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Desactiva el reintento automático tras un 401. */
    skipAuthRefresh?: boolean;
    /** Desactiva el reintento automático tras un CSRF inválido. */
    skipCsrfRetry?: boolean;
    _retry?: boolean;
    _csrfRetried?: boolean;
  }
}

let accessToken: string | null = null;
let refreshPromise: Promise<AuthSession | null> | null = null;
let sessionListener: ((session: AuthSession | null) => void) | null = null;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: ProblemDetails,
  ) {
    super(problem.message);
    this.name = 'ApiError';
  }

  get code(): string {
    return this.problem.code;
  }
}

/**
 * React Query retry policy: a 4xx answer is deterministic, so retrying it only
 * delays the message the user needs to see. Network and 5xx failures get one
 * extra attempt.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

export function setSessionListener(
  listener: (session: AuthSession | null) => void,
): () => void {
  sessionListener = listener;
  return () => {
    if (sessionListener === listener) sessionListener = null;
  };
}

function applySession(session: AuthSession): void {
  accessToken = session.accessToken;
  sessionListener?.(session);
}

function clearLocalSession(): void {
  accessToken = null;
  sessionListener?.(null);
}

export function readCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const value = part.trim();
    if (value.startsWith(prefix)) {
      return decodeURIComponent(value.slice(prefix.length));
    }
  }
  return undefined;
}

function defaultCode(status: number): string {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 422:
      return 'UNPROCESSABLE_ENTITY';
    case 429:
      return 'RATE_LIMITED';
    default:
      return 'ERROR';
  }
}

function toProblem(data: unknown, status: number, statusText?: string): ProblemDetails {
  if (data && typeof data === 'object') {
    const body = data as Partial<ProblemDetails>;
    return {
      status: body.status ?? status,
      code: body.code ?? defaultCode(status),
      message: body.message ?? 'Ocurrió un error.',
      details: body.details,
      trace_id: body.trace_id,
    };
  }

  return {
    status,
    code: defaultCode(status),
    message:
      statusText || 'No pudimos completar la solicitud. Intenta de nuevo.',
  };
}

function isRefreshable(path: string): boolean {
  return !NON_REFRESHABLE_PATHS.some((prefix) => path.startsWith(prefix));
}

function toHeaderRecord(headers: HeadersInit | undefined): Record<string, string> {
  const record: Record<string, string> = {};
  new Headers(headers).forEach((value, key) => {
    record[key] = value;
  });
  return record;
}

/**
 * Instancia única del front. Todas las pantallas pasan por aquí: la sesión y
 * el CSRF viven en los interceptores, no en cada llamada.
 */
export const http = axios.create({
  baseURL: API_BASE,
  timeout: 30_000,
  withCredentials: true,
  headers: { Accept: 'application/json' },
});

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const path = config.url ?? '';
  const method = (config.method ?? 'get').toLowerCase();

  config.headers.set('Accept', 'application/json');

  if (accessToken && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }

  if (config.data !== undefined && config.data !== null && !config.headers.has('Content-Type')) {
    config.headers.set('Content-Type', 'application/json');
  }

  if (!SAFE_METHODS.has(method)) {
    const csrf = readCookie(CSRF_COOKIE);
    if (csrf) config.headers.set(CSRF_HEADER, csrf);
  }

  config.withCredentials = true;
  return config;
});

http.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (!error.response) {
      throw new ApiError(0, {
        status: 0,
        code: error.code === 'ECONNABORTED' ? 'TIMEOUT' : 'NETWORK_ERROR',
        message:
          error.code === 'ECONNABORTED'
            ? 'La solicitud tardó demasiado. Intenta de nuevo.'
            : 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
      });
    }

    const response = error.response;
    const problem = toProblem(
      response.data,
      response.status,
      response.statusText,
    );
    const config = error.config as (InternalAxiosRequestConfig & {
      skipAuthRefresh?: boolean;
      skipCsrfRetry?: boolean;
      _retry?: boolean;
      _csrfRetried?: boolean;
    }) | undefined;

    if (!config) throw new ApiError(response.status, problem);

    const path = config.url ?? '';
    const method = (config.method ?? 'get').toLowerCase();

    if (
      response.status === 401 &&
      !config._retry &&
      !config.skipAuthRefresh &&
      isRefreshable(path)
    ) {
      config._retry = true;
      const session = await refreshSession();
      if (session) return http.request(config);
    }

    if (
      response.status === 403 &&
      problem.code === 'ACCOUNT_SUSPENDED'
    ) {
      // El access token puede seguir vivo, pero la cuenta ya no puede operar.
      clearLocalSession();
      throw new ApiError(response.status, problem);
    }

    if (
      response.status === 403 &&
      problem.code === 'CSRF_TOKEN_INVALID' &&
      !config._csrfRetried &&
      !config.skipCsrfRetry &&
      !SAFE_METHODS.has(method)
    ) {
      config._csrfRetried = true;
      await ensureCsrf(true);
      return http.request(config);
    }

    throw new ApiError(response.status, problem);
  },
);

export async function ensureCsrf(force = false): Promise<string | undefined> {
  const existing = readCookie(CSRF_COOKIE);
  if (existing && !force) return existing;

  try {
    const response = await http.get<{ csrfToken?: string }>('/auth/csrf', {
      skipAuthRefresh: true,
      skipCsrfRetry: true,
    });
    return response.data.csrfToken ?? readCookie(CSRF_COOKIE) ?? existing;
  } catch {
    return existing;
  }
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
  retry = true,
): Promise<T> {
  const config: AxiosRequestConfig = {
    url: path,
    method: (init.method ?? 'GET').toUpperCase(),
    headers: toHeaderRecord(init.headers),
    data: init.body,
    skipAuthRefresh: !retry,
    signal: init.signal ?? undefined,
  };

  const response = await http.request<T>(config);

  if (response.status === 204) return undefined as T;
  return response.data;
}

export async function refreshSession(): Promise<AuthSession | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const csrf = await ensureCsrf();

      const attempt = () =>
        http.post<AuthSession>(
          '/auth/refresh',
          {},
          {
            skipAuthRefresh: true,
            skipCsrfRetry: true,
            headers: csrf ? { [CSRF_HEADER]: csrf } : undefined,
          },
        );

      let response;
      try {
        response = await attempt();
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.status === 403 &&
          error.code === 'CSRF_TOKEN_INVALID'
        ) {
          const freshCsrf = await ensureCsrf(true);
          response = await http.post<AuthSession>(
            '/auth/refresh',
            {},
            {
              skipAuthRefresh: true,
              skipCsrfRetry: true,
              headers: freshCsrf ? { [CSRF_HEADER]: freshCsrf } : undefined,
            },
          );
        } else {
          throw error;
        }
      }

      applySession(response.data);
      return response.data;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        clearLocalSession();
      }
      return null;
    }
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function restoreSession(): Promise<AuthSession | null> {
  await ensureCsrf();
  return refreshSession();
}

export async function login(
  email: string,
  password: string,
): Promise<AuthSession> {
  const session = await request<AuthSession>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  applySession(session);
  return session;
}

export function register(input: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<RegisterResult> {
  return request<RegisterResult>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function verifyEmail(token: string): Promise<MessageResult> {
  return request<MessageResult>('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export function forgotPassword(email: string): Promise<ForgotPasswordResult> {
  return request<ForgotPasswordResult>('/auth/password/forgot', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function resetPassword(
  token: string,
  password: string,
): Promise<MessageResult> {
  return request<MessageResult>('/auth/password/reset', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

export function fetchMe(): Promise<PublicUser> {
  return request<PublicUser>('/auth/me');
}

export function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<MessageResult> {
  return request<MessageResult>('/auth/password/change', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getAuthProviders(): Promise<AuthProviders> {
  return request<AuthProviders>('/auth/providers', {}, false);
}

export async function logout(): Promise<void> {
  try {
    await request<void>(
      '/auth/logout',
      {
        method: 'POST',
        body: '{}',
      },
      false,
    );
  } finally {
    clearLocalSession();
  }
}

export async function logoutAll(): Promise<MessageResult> {
  try {
    return await request<MessageResult>('/auth/logout-all', {
      method: 'POST',
      body: '{}',
    });
  } finally {
    clearLocalSession();
  }
}

export function startGoogleOAuth(): void {
  const returnTo = encodeURIComponent('/auth/callback');
  window.location.assign(
    `${API_BASE}/auth/oauth/google/start?return_to=${returnTo}`,
  );
}
