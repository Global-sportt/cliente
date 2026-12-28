export function makeHeaders() {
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

export const makeHttp200Ok = () => ({ status: 200, data: { ok: true } });

export const makeHttp204Null = () => ({ status: 204, data: null });

export const makeRequest = () => ({ method: 'DELETE' as const });

export const makeHttp200Saved = () => ({ status: 200, data: { saved: true } });

export const makeRequest2 = () => ({
  method: 'POST' as const,
  params: { q: '1' },
  data: { name: 'n' },
});

export const makeHttp200AccessToken = () => ({
  status: 200,
  data: {
    accessToken: 'access-1',
    refreshToken: 'r',
    user: { id: 'u1', email: 'a@b.c', displayName: null, emailVerified: true },
  },
});

export const makeHttp200Response = () => ({ status: 200, data: [] });

export const mockEmail = 'a@b.c';

export const mockPassword = 'secret';

export const sampleData = {
  pingRoute: '/ping',
  noopRoute: '/noop',
  itemsRoute: '/items',
  meEstablishmentsRoute: '/me/establishments',
} as const;
