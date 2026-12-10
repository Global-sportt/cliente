/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiError, request } from '../api/client';
import { installTransport } from '../api/testTransport';
import {
  clearPermissionsCache,
  readPermissionsCache,
  rememberPermissions,
} from '../api/permissionsCache';
import { AuthProvider, useAuth } from './AuthProvider';

const sessionPayload = {
  accessToken: 'token-de-prueba',
  tokenType: 'Bearer' as const,
  expiresIn: 3600,
  accessTokenExpiresAt: '2026-12-10T07:00:00.000Z',
  user: {
    id: 'user-1',
    email: 'ana@mock.test',
    status: 'active',
    emailVerified: true,
    displayName: 'Ana',
    avatarUrl: null,
    locale: 'es-CO',
    createdAt: new Date(0).toISOString(),
  },
};

const unauthenticated = {
  status: 401,
  code: 'UNAUTHENTICATED',
  message: 'La sesión venció.',
};

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  clearPermissionsCache();
  let refreshes = 0;
  transport = installTransport((config) => {
    const url = config.url ?? '';
    if (url === '/auth/csrf') return { status: 200, data: { csrfToken: 'csrf-1' } };
    if (url === '/auth/refresh') {
      refreshes += 1;
      return refreshes === 1
        ? { status: 200, data: sessionPayload }
        : { status: 401, data: unauthenticated };
    }
    if (url.startsWith('/establishments')) {
      return { status: 401, data: unauthenticated };
    }
    return { status: 200, data: null };
  });
});

afterEach(() => {
  cleanup();
  transport.restore();
});

function Status() {
  const { status, user } = useAuth();
  return <p>{`${status}:${user?.email ?? 'sin-usuario'}`}</p>;
}

describe('sesión vencida con el cliente real', () => {
  it('un refresh fallido cierra la sesión y vacía las cachés de consultas y permisos', async () => {
    const client = new QueryClient();
    client.setQueryData(['bookings', 'est-1'], ['fila cacheada']);
    rememberPermissions({
      version: 'v1',
      establishmentId: 'est-1',
      role: 'owner',
      membershipStatus: 'active',
      isPlatformAdmin: false,
      permissions: { 'report:read': 'establishment' },
    });

    render(
      <QueryClientProvider client={client}>
        <AuthProvider>
          <Status />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(screen.getByText('authenticated:ana@mock.test')).toBeTruthy(),
    );
    expect(client.getQueryCache().getAll()).toHaveLength(1);
    expect(readPermissionsCache('est-1')).toBeDefined();

    // La API responde 401, el refresh también falla y el cliente avisa al provider.
    await act(async () => {
      await expect(request('/establishments/est-1')).rejects.toBeInstanceOf(ApiError);
    });

    expect(screen.getByText('anonymous:sin-usuario')).toBeTruthy();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(readPermissionsCache('est-1')).toBeUndefined();
    expect(transport.requests.filter((item) => item.url === '/auth/refresh')).toHaveLength(2);
  });
});
