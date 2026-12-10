/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

let preview = true;

vi.mock('../api/client', () => ({
  restoreSession: vi.fn().mockResolvedValue(null),
  setSessionListener: vi.fn(() => () => undefined),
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

function Status() {
  const { status, user } = useAuth();
  return <p>{`${status}:${user?.email ?? 'sin-usuario'}`}</p>;
}

function renderProvider() {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Status />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AuthProvider', () => {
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
});
