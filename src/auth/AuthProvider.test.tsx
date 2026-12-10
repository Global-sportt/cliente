/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let preview = true;

const session = vi.hoisted(() => ({
  listener: null as null | ((value: unknown) => void),
}));

vi.mock('../api/client', () => ({
  restoreSession: vi.fn().mockResolvedValue(null),
  setSessionListener: vi.fn((listener: (value: unknown) => void) => {
    session.listener = listener;
    return () => undefined;
  }),
  login: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
  fetchMe: vi.fn(),
}));

vi.mock('./routePreview', () => ({
  routesPreviewOpen: () => preview,
  PREVIEW_USER: {
    id: 'preview-user',
    email: 'preview@globalsport.local',
    status: 'active',
    emailVerified: true,
    displayName: 'Vista previa',
    avatarUrl: null,
    locale: 'es-CO',
    createdAt: new Date(0).toISOString(),
  },
}));

import { AuthProvider, useAuth } from './AuthProvider';
import { restoreSession } from '../api/client';
import {
  clearPermissionsCache,
  readPermissionsCache,
  rememberPermissions,
} from '../api/permissionsCache';

function Status() {
  const { status, user } = useAuth();
  return <p>{`${status}:${user?.email ?? 'sin-usuario'}`}</p>;
}

function renderProvider(client = new QueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Status />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AuthProvider', () => {
  beforeEach(() => {
    session.listener = null;
    vi.mocked(restoreSession).mockResolvedValue(null);
    clearPermissionsCache();
  });

  afterEach(cleanup);

  it('entra en vista previa autenticada cuando no hay sesión', async () => {
    preview = true;
    renderProvider();
    await waitFor(() => {
      expect(screen.getByText('authenticated:preview@globalsport.local')).toBeTruthy();
    });
  });

  it('queda anónimo cuando la vista previa está desactivada', async () => {
    preview = false;
    renderProvider();
    await waitFor(() => {
      expect(screen.getByText('anonymous:sin-usuario')).toBeTruthy();
    });
  });

  it('exige el provider para leer la sesión', () => {
    expect(() => renderHook(() => useAuth())).toThrow(
      'useAuth debe usarse dentro de AuthProvider',
    );
  });

  it('limpia la caché de consultas cuando la sesión se pierde', async () => {
    preview = false;
    vi.mocked(restoreSession).mockResolvedValue({
      accessToken: 'token-de-prueba',
      tokenType: 'Bearer',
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
    });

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
    expect(readPermissionsCache('est-1')).toBeDefined();

    renderProvider(client);

    await waitFor(() => expect(screen.getByText('authenticated:ana@mock.test')).toBeTruthy());
    expect(client.getQueryCache().getAll()).toHaveLength(1);

    act(() => session.listener?.(null));

    expect(screen.getByText('anonymous:sin-usuario')).toBeTruthy();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(readPermissionsCache('est-1')).toBeUndefined();
  });
});
