/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';
import { ProtectedRoute } from './ProtectedRoute';
import { PREVIEW_USER } from './routePreview';

let preview = true;

const session = vi.hoisted(() => ({
  listener: null as null | ((value: unknown) => void),
}));

vi.mock('../api/client', () => ({
  fetchResidenceCities: vi.fn().mockResolvedValue([
    { code: '11001', name: 'Bogotá', department: 'Bogotá D.C.' },
  ]),
  restoreSession: vi.fn().mockResolvedValue(null),
  setSessionListener: vi.fn((listener: (value: unknown) => void) => {
    session.listener = listener;
    return () => undefined;
  }),
  login: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
  fetchMe: vi.fn(),
  getAuthProviders: vi.fn().mockResolvedValue({ password: true, google: false }),
  resetPassword: vi.fn(),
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

import { AuthProvider, useAuth, useOptionalAuth } from './AuthProvider';
import { resetPassword, restoreSession } from '../api/client';
import {
  clearPermissionsCache,
  readPermissionsCache,
  rememberPermissions,
} from '../api/permissionsCache';

function Status() {
  const { status, user } = useAuth();
  return <p>{`${status}:${user?.email ?? 'sin-usuario'}`}</p>;
}

function renderProvider(client = new QueryClient(), children: ReactNode = <Status />) {
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        {children}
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
    renderProvider(undefined, (
      <MemoryRouter initialEntries={['/cuenta?origen=correo']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/cuenta" element={<Status />} />
          </Route>
        </Routes>
      </MemoryRouter>
    ));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('No pudimos restaurar tu sesión');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('authenticated:jugador@example.com')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    { path: '/login', element: <LoginPage />, button: 'Iniciar sesión' },
    { path: '/registro', element: <RegisterPage />, button: 'Crear usuario' },
  ])('mantiene disponible $path cuando falla la restauración', async ({ path, element, button }) => {
    preview = false;
    vi.mocked(restoreSession).mockRejectedValueOnce(new Error('Sin conexión'));
    renderProvider(undefined, (
      <MemoryRouter initialEntries={[path]}>
        <Status />
        {element}
      </MemoryRouter>
    ));

    expect(await screen.findByText('restore-error:sin-usuario')).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: button }).disabled).toBe(false);
  });

  it('permite cambiar la contraseña con un enlace válido aunque falle el refresh', async () => {
    preview = false;
    vi.mocked(restoreSession).mockRejectedValueOnce(new Error('Servicio no disponible'));
    vi.mocked(resetPassword).mockResolvedValueOnce({ message: 'Contraseña actualizada' });
    renderProvider(undefined, (
      <MemoryRouter initialEntries={['/reset-password?token=reset-token']}>
        <Status />
        <ResetPasswordPage />
      </MemoryRouter>
    ));

    expect(await screen.findByText('restore-error:sin-usuario')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Contraseña nueva'), { target: { value: 'frase-segura-123' } });
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), { target: { value: 'frase-segura-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(await screen.findByRole('heading', { name: 'Contraseña actualizada' })).toBeTruthy();
    expect(resetPassword).toHaveBeenCalledWith('reset-token', 'frase-segura-123');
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
        ...PREVIEW_USER,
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

  it('useOptionalAuth devuelve null fuera del proveedor y el contexto dentro', async () => {
    function OptionalStatus() {
      const auth = useOptionalAuth();
      return <p>{auth ? auth.status : 'sin-proveedor'}</p>;
    }

    const outside = renderHook(() => useOptionalAuth());
    expect(outside.result.current).toBeNull();
    outside.unmount();

    renderProvider(new QueryClient(), <OptionalStatus />);

    await waitFor(() =>
      expect(screen.getByText('anonymous')).toBeTruthy(),
    );
  });
});
