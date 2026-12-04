import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { http } from './client';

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
