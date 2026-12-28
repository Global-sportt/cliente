/** @vitest-environment jsdom */
import {
  sampleData,
  makeHttp200CsrfToken,
  makeHttp200SessionPayload,
  makeHttp401Unauthenticated,
  makeHttp200Null,
  makeSetQueryData,
  makeSetQueryData2,
  makeRememberPermissions,
  mockReadPermissionsCache,
  makeForbiddenError,
  makeNetworkError,
  makeTimeoutError,
} from './mocks/sessionExpiry.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiError, request } from '../../src/api/client';
import { installTransport, type TransportReply } from '../api/mocks/testTransport.mock';
import {
  clearPermissionsCache,
  readPermissionsCache,
  rememberPermissions,
} from '../../src/api/permissionsCache';
import { AuthProvider, useAuth } from '../../src/auth/AuthProvider';

let transport: ReturnType<typeof installTransport>;

/** La primera petición a `/auth/refresh` renueva; las siguientes responden lo indicado. */
function respondWithRefresh(refreshReply: TransportReply) {
  let refreshes = 0;
  transport.setHandler((config) => {
    const url = config.url ?? '';
    if (url === '/auth/csrf') return makeHttp200CsrfToken();
    if (url === '/auth/refresh') {
      refreshes += 1;
      return refreshes === 1 ? makeHttp200SessionPayload() : refreshReply;
    }
    if (url.startsWith('/establishments')) {
      return makeHttp401Unauthenticated();
    }
    return makeHttp200Null();
  });
}

beforeEach(() => {
  clearPermissionsCache();
  transport = installTransport(() => (makeHttp200Null()));
});

afterEach(() => {
  cleanup();
  transport.restore();
});

function Status() {
  const { status, user } = useAuth();
  return <p>{`${status}:${user?.email ?? 'sin-usuario'}`}</p>;
}

function mount() {
  const client = new QueryClient();
  client.setQueryData(makeSetQueryData(), makeSetQueryData2());
  rememberPermissions(makeRememberPermissions());

  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Status />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return client;
}

async function expireSession() {
  await act(async () => {
    await expect(request(sampleData.establishmentsEst1Route)).rejects.toBeInstanceOf(ApiError);
  });
}

describe('sesión vencida con el cliente real', () => {
  it('un 401 en el refresh cierra la sesión y vacía las cachés de consultas y permisos', async () => {
    respondWithRefresh(makeHttp401Unauthenticated());
    const client = mount();

    await waitFor(() =>
      expect(screen.getByText('authenticated:ana@mock.test')).toBeTruthy(),
    );
    expect(client.getQueryCache().getAll()).toHaveLength(1);
    expect(readPermissionsCache(mockReadPermissionsCache)).toBeDefined();

    await expireSession();

    expect(screen.getByText('anonymous:sin-usuario')).toBeTruthy();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(readPermissionsCache(mockReadPermissionsCache)).toBeUndefined();
    expect(transport.requests.filter((item) => item.url === '/auth/refresh')).toHaveLength(2);
  });

  it('un 403 definitivo también cierra la sesión', async () => {
    respondWithRefresh(makeForbiddenError());
    const client = mount();

    await waitFor(() =>
      expect(screen.getByText('authenticated:ana@mock.test')).toBeTruthy(),
    );

    await expireSession();

    expect(screen.getByText('anonymous:sin-usuario')).toBeTruthy();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(readPermissionsCache(mockReadPermissionsCache)).toBeUndefined();
  });

  it('un fallo de red en el refresh conserva la sesión y las cachés', async () => {
    respondWithRefresh(makeNetworkError());
    const client = mount();

    await waitFor(() =>
      expect(screen.getByText('authenticated:ana@mock.test')).toBeTruthy(),
    );

    await expireSession();

    expect(screen.getByText('authenticated:ana@mock.test')).toBeTruthy();
    expect(client.getQueryCache().getAll()).toHaveLength(1);
    expect(readPermissionsCache(mockReadPermissionsCache)).toBeDefined();
  });

  it('un timeout en el refresh conserva la sesión y las cachés', async () => {
    respondWithRefresh(makeTimeoutError());
    const client = mount();

    await waitFor(() =>
      expect(screen.getByText('authenticated:ana@mock.test')).toBeTruthy(),
    );

    await expireSession();

    expect(screen.getByText('authenticated:ana@mock.test')).toBeTruthy();
    expect(client.getQueryCache().getAll()).toHaveLength(1);
    expect(readPermissionsCache(mockReadPermissionsCache)).toBeDefined();
  });
});
