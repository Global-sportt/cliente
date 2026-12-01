import { beforeEach, describe, expect, it, vi } from 'vitest';

const httpRequest = vi.hoisted(() => vi.fn());

vi.mock('axios', () => {
  const create = vi.fn(() => ({
    request: httpRequest,
    get: vi.fn(),
    post: vi.fn(),
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() },
    },
    defaults: { headers: { common: {} } },
  }));
  return {
    default: { create },
    AxiosError: class AxiosError extends Error {},
  };
});

import { request } from './client';

describe('request (Axios)', () => {
  beforeEach(() => {
    httpRequest.mockReset();
  });

  it('devuelve data y trata 204', async () => {
    httpRequest.mockResolvedValueOnce({ status: 200, data: { ok: true } });
    await expect(request<{ ok: boolean }>('/ping')).resolves.toEqual({ ok: true });
    expect(httpRequest).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/ping' }),
    );

    httpRequest.mockResolvedValueOnce({ status: 204, data: null });
    await expect(request<void>('/noop', { method: 'DELETE' })).resolves.toBeUndefined();
  });
});