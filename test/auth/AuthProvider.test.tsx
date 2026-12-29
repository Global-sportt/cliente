/** @vitest-environment jsdom */
import {
  sampleData,
  mockAccessToken,
  mockAccessTokenExpiresAt,
  mockEmail,
  makeCases,
  makeMockedResponse,
  makeCases2,
  makeContrasenaNuevaInput,
  mockAccessToken2,
  mockAccessTokenExpiresAt2,
  mockUserId,
  mockEmail2,
  mockDisplayName,
  makeSetQueryData,
  makeSetQueryData2,
  makeRememberPermissions,
  mockReadPermissionsCache,
} from './mocks/AuthProvider.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../../src/pages/LoginPage';
import { RegisterPage } from '../../src/pages/RegisterPage';
import { ResetPasswordPage } from '../../src/pages/ResetPasswordPage';
import { ProtectedRoute } from '../../src/auth/ProtectedRoute';
import { PREVIEW_USER } from '../../src/auth/routePreview';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

let preview = true;

const session = vi.hoisted(() => ({
  listener: null as null | ((value: unknown) => void),
}));

vi.mock('../../src/api/client', () => ({
  fetchResidenceCities: vi.fn().mockResolvedValue([
    { code: initialStateData.code, name: initialStateData.name, department: initialStateData.department },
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

vi.mock('../../src/auth/routePreview', () => ({
  routesPreviewOpen: () => preview,
  PREVIEW_USER: {
    id: initialStateData.id,
    email: initialStateData.email,
    status: initialStateData.status,
    emailVerified: true,
    displayName: initialStateData.displayName,
    firstName: initialStateData.firstName,
    lastName: initialStateData.lastName,
    nationalId: null,
    residenceAddress: null,
    residenceCity: null,
    birthDate: null,
    sex: null,
    avatarUrl: null,
    locale: initialStateData.locale,
    createdAt: new Date(0).toISOString(),
  },
}));

import { AuthProvider, useAuth, useOptionalAuth } from '../../src/auth/AuthProvider';
import { resetPassword, restoreSession } from '../../src/api/client';
import {
  clearPermissionsCache,
  readPermissionsCache,
  rememberPermissions,
} from '../../src/api/permissionsCache';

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
        accessToken: mockAccessToken,
        tokenType: 'Bearer',
        expiresIn: 900,
        accessTokenExpiresAt: mockAccessTokenExpiresAt,
        user: { ...PREVIEW_USER, email: mockEmail },
      });
    renderProvider(undefined, (
      <MemoryRouter initialEntries={makeCases()}>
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
    vi.mocked(resetPassword).mockResolvedValueOnce(makeMockedResponse());
    renderProvider(undefined, (
      <MemoryRouter initialEntries={makeCases2()}>
        <Status />
        <ResetPasswordPage />
      </MemoryRouter>
    ));

    expect(await screen.findByText('restore-error:sin-usuario')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Contraseña nueva'), makeContrasenaNuevaInput());
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), makeContrasenaNuevaInput());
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
      accessToken: mockAccessToken2,
      tokenType: 'Bearer',
      expiresIn: 3600,
      accessTokenExpiresAt: mockAccessTokenExpiresAt2,
      user: {
        ...PREVIEW_USER,
        id: mockUserId,
        email: mockEmail2,
        status: sampleData.status,
        emailVerified: true,
        displayName: mockDisplayName,
        avatarUrl: null,
        locale: 'es-CO',
        createdAt: new Date(0).toISOString(),
      },
    });

    const client = new QueryClient();
    client.setQueryData(makeSetQueryData(), makeSetQueryData2());

    rememberPermissions(makeRememberPermissions());
    expect(readPermissionsCache(mockReadPermissionsCache)).toBeDefined();

    renderProvider(client);

    await waitFor(() => expect(screen.getByText('authenticated:ana@mock.test')).toBeTruthy());
    expect(client.getQueryCache().getAll()).toHaveLength(1);

    act(() => session.listener?.(null));

    expect(screen.getByText('anonymous:sin-usuario')).toBeTruthy();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(readPermissionsCache(mockReadPermissionsCache)).toBeUndefined();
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
