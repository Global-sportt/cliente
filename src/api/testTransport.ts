import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { http, login, logout } from './client';
import { PREVIEW_USER } from '../auth/routePreview';

export type TransportReply =
  | { status: number; data?: unknown; statusText?: string }
  | { error: 'network' | 'timeout' };

export type TransportHandler = (
  config: InternalAxiosRequestConfig,
) => TransportReply | Promise<TransportReply>;

/**
 * Sustituye solo el transporte de Axios para que el cliente real (sesión,
 * CSRF, normalización de errores) siga ejecutándose en las pruebas.
 */
export function installTransport(handler: TransportHandler = () => ({ status: 200, data: null })) {
  const original = http.defaults.adapter;
  const requests: InternalAxiosRequestConfig[] = [];
  let current = handler;

  const adapter: AxiosAdapter = async (config) => {
    const request = config as InternalAxiosRequestConfig;
    requests.push(request);
    const reply = await current(request);

    if ('error' in reply) {
      throw new AxiosError(
        reply.error === 'timeout' ? 'timeout of 30000ms exceeded' : 'Network Error',
        reply.error === 'timeout' ? 'ECONNABORTED' : 'ERR_NETWORK',
        request,
      );
    }

    const response: AxiosResponse = {
      data: reply.data,
      status: reply.status,
      statusText: reply.statusText ?? '',
      headers: {},
      config: request,
    };
    if (reply.status >= 400) {
      throw new AxiosError(
        `Request failed with status code ${reply.status}`,
        'ERR_BAD_REQUEST',
        request,
        undefined,
        response,
      );
    }
    return response;
  };

  http.defaults.adapter = adapter;
  return {
    requests,
    setHandler(next: TransportHandler) {
      current = next;
    },
    restore() {
      http.defaults.adapter = original;
    },
  };
}

/**
 * Ejercita un 401 tardío cuyo `refresh` ya pertenece a otra cuenta: la
 * operación original llega cuando la sesión cambió, así que no puede
 * entregarse ni reenviarse bajo la sesión nueva.
 *
 * Devuelve el error que vio la persona que llamó y las rutas que viajaron.
 */
export async function runLateSessionSwitch(
  transport: ReturnType<typeof installTransport>,
  call: () => Promise<unknown>,
  target: { url: string; method?: string },
): Promise<{ error: unknown; urls: string[] }> {
  const method = target.method ?? 'get';
  transport.setHandler((request) => {
    const url = request.url ?? '';
    if (url === '/auth/login') {
      return {
        status: 200,
        data: { user: { ...PREVIEW_USER, id: 'first' }, accessToken: 'first' },
      };
    }
    if (url === '/auth/refresh') {
      return {
        status: 200,
        data: { user: { ...PREVIEW_USER, id: 'second' }, accessToken: 'second' },
      };
    }
    if (url === '/auth/logout') return { status: 204 };
    if (url === target.url && (request.method ?? 'get').toLowerCase() === method) {
      return {
        status: 401,
        data: { code: 'UNAUTHENTICATED', message: 'Sesión vencida.' },
      };
    }
    throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
  });

  await login('first@example.test', 'password');
  let error: unknown = null;
  try {
    await call();
  } catch (thrown) {
    error = thrown;
  } finally {
    await logout();
  }

  return { error, urls: transport.requests.map(({ url }) => url ?? '') };
}
