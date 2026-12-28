import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { http, login, logout } from '../../../src/api/client';
import { PREVIEW_USER } from '../../../src/auth/routePreview';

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
 * Ejercita una respuesta 200 que llega cuando la sesión ya cambió: el cuerpo es
 * de la cuenta anterior, así que el cliente no puede entregarlo a la nueva ni
 * volver a pedirlo. Con `switchSession: false` corre el mismo camino sin mover
 * la sesión (control): la petición resuelve con sus datos y viaja una sola vez.
 */
export async function runLateSuccessSessionSwitch(
  transport: ReturnType<typeof installTransport>,
  call: () => Promise<unknown>,
  target: { url: string; method?: string; data: unknown },
  options: { switchSession?: boolean } = {},
): Promise<{ result: unknown; error: unknown; urls: string[] }> {
  const method = target.method ?? 'get';
  const switchSession = options.switchSession ?? true;

  // La respuesta de la cuenta anterior se libera a mano, después del cambio.
  let release: ((reply: TransportReply) => void) | undefined;
  const gate = new Promise<TransportReply>((resolve) => {
    release = resolve;
  });

  transport.setHandler((request) => {
    const url = request.url ?? '';
    if (url === '/auth/login') {
      return {
        status: 200,
        data: { user: { ...PREVIEW_USER, id: 'first' }, accessToken: 'first' },
      };
    }
    if (url === '/auth/logout') return { status: 204 };
    if (url === target.url && (request.method ?? 'get').toLowerCase() === method) {
      return gate;
    }
    throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
  });

  await login('first@example.test', 'password');
  const pending = call();
  await untilSent(
    transport,
    target.url,
    method,
  );
  if (switchSession) {
    await logout();
    await login('second@example.test', 'password');
  }
  release!({ status: 200, data: target.data });

  let result: unknown = null;
  let error: unknown = null;
  try {
    result = await pending;
  } catch (thrown) {
    error = thrown;
  }
  if (!switchSession) await logout();

  return { result, error, urls: transport.requests.map(({ url }) => url ?? '') };
}

/** Espera (sin temporizadores largos) a que la petición esté en vuelo. */
async function untilSent(
  transport: ReturnType<typeof installTransport>,
  url: string,
  method: string,
): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const sent = transport.requests.some(
      (request) =>
        request.url === url && (request.method ?? 'get').toLowerCase() === method,
    );
    if (sent) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error(`La petición ${method.toUpperCase()} ${url} nunca salió.`);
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
