import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const httpRequest = vi.hoisted(() => vi.fn());
const requestHandlers = vi.hoisted(() => [] as Array<(config: InternalConfig) => InternalConfig | Promise<InternalConfig>>);

type InternalConfig = {
  url?: string;
  method?: string;
  data?: unknown;
  params?: Record<string, unknown>;
  headers: {
    set: (key: string, value: string) => void;
    has: (key: string) => boolean;
    get: (key: string) => string | undefined;
  };
  withCredentials?: boolean;
};

function makeHeaders() {
  const values = new Map<string, string>();
  return {
    set(key: string, value: string) {
      values.set(key, value);
    },
    has(key: string) {
      return values.has(key);
    },
    get(key: string) {
      return values.get(key);
    },
  };
}

vi.mock('axios', () => {
  const instance = {
    request: vi.fn(async (raw: InternalConfig) => {
      let config: InternalConfig = {
        ...raw,
        method: (raw.method ?? 'get').toLowerCase(),
        url: raw.url ?? '',
        headers: raw.headers?.set ? raw.headers : makeHeaders(),
      };
      for (const handler of requestHandlers) {
        config = await handler(config);
      }
      return httpRequest(config);
    }),
    get: vi.fn(),
    post: vi.fn(),
    interceptors: {
      request: {
        use: (fn: (config: InternalConfig) => InternalConfig) => {
          requestHandlers.push(fn);
        },
      },
      response: { use: vi.fn() },
    },
    defaults: { headers: { common: {} } },
  };
  return {
    default: { create: vi.fn(() => instance) },
    AxiosError: class AxiosError extends Error {
      response?: { status: number; data: unknown; statusText?: string };
      config?: InternalConfig;
      code?: string;
    },
  };
});

import { login, request } from './client';

describe('request (Axios)', () => {
  beforeEach(() => {
    httpRequest.mockReset();
    vi.stubGlobal('document', { cookie: '' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('devuelve data y trata 204', async () => {
    httpRequest.mockResolvedValueOnce({ status: 200, data: { ok: true } });
    await expect(request<{ ok: boolean }>('/ping')).resolves.toEqual({ ok: true });
    expect(httpRequest).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/ping', withCredentials: true }),
    );

    httpRequest.mockResolvedValueOnce({ status: 204, data: null });
    await expect(request<void>('/noop', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('pasa params y aplica interceptor de JSON y CSRF en POST', async () => {
    vi.stubGlobal('document', {
      cookie: 'reservas_csrf=token-abc; other=x',
    });
    httpRequest.mockImplementation(async (config: InternalConfig) => {
      expect(config.params).toEqual({ q: '1' });
      expect(config.headers.get('Content-Type')).toBe('application/json');
      expect(config.headers.get('X-CSRF-Token')).toBe('token-abc');
      expect(config.withCredentials).toBe(true);
      return { status: 200, data: { saved: true } };
    });

    await expect(
      request('/items', {
        method: 'POST',
        params: { q: '1' },
        data: { name: 'n' },
      }),
    ).resolves.toEqual({ saved: true });
  });

  it('adjunta Authorization tras login en rutas no auth', async () => {
    httpRequest
      .mockResolvedValueOnce({
        status: 200,
        data: {
          accessToken: 'access-1',
          refreshToken: 'r',
          user: { id: 'u1', email: 'a@b.c', displayName: null, emailVerified: true },
        },
      })
      .mockImplementation(async (config: InternalConfig) => {
        expect(config.headers.get('Authorization')).toBe('Bearer access-1');
        return { status: 200, data: [] };
      });

    await login('a@b.c', 'secret');
    await request('/me/establishments');
  });
});