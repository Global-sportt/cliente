/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { restoreSession } from '../api/client';
import { PREVIEW_USER } from './routePreview';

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
    firstName: 'Vista',
    lastName: 'previa',
    nationalId: null,
    residenceAddress: null,
    residenceCity: null,
    birthDate: null,
    sex: null,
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

  it('permite reintentar la restauración tras fallos y recupera la sesión', async () => {
    preview = false;
    const restore = vi.mocked(restoreSession);
    restore
      .mockRejectedValueOnce(new Error('Sin conexión'))
      .mockRejectedValueOnce(new Error('Servicio no disponible'))
      .mockResolvedValueOnce({
        accessToken: 'token',
        tokenType: 'Bearer',
        expiresIn: 900,
        accessTokenExpiresAt: '2026-12-11T00:00:00Z',
        user: { ...PREVIEW_USER, email: 'jugador@example.com' },
      });
    renderProvider();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('No pudimos restaurar tu sesión');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('authenticated:jugador@example.com')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
