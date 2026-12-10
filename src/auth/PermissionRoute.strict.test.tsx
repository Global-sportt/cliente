/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PermissionsSnapshot } from '../api/permissions';
import { clearPermissionsCache, readPermissionsCache, rememberPermissions } from '../api/permissionsCache';
import { installTransport, type TransportHandler } from '../api/testTransport';
import type { AuthSession } from '../api/types';
import { LoginPage } from '../pages/LoginPage';
import { AuthProvider } from './AuthProvider';
import { PermissionRoute, ProtectedRoute } from './ProtectedRoute';
import { PREVIEW_USER } from './routePreview';

vi.mock('./guardMode', () => ({ AUTHZ_GUARD_MODE: 'strict', authzGuardEnabled: true }));

const from = '/panel/e1/espacios?vista=detalle';
const snapshot: PermissionsSnapshot = {
  version: 'venue-permissions',
  establishmentId: 'e1',
  role: 'player',
  membershipStatus: 'active',
  isPlatformAdmin: false,
  permissions: { 'space:read': 'establishment' },
};
const session: AuthSession = {
  accessToken: 'initial',
  tokenType: 'Bearer',
  expiresIn: 900,
  accessTokenExpiresAt: '2026-12-11T00:00:00Z',
  user: PREVIEW_USER,
};

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  vi.stubEnv('VITE_ROUTES_UNPROTECTED', '0');
  transport = installTransport();
});

afterEach(() => {
  cleanup();
  transport.restore();
  clearPermissionsCache();
  vi.unstubAllEnvs();
});

function Destination() {
  const { pathname, search } = useLocation();
  return <p>{pathname}{search}</p>;
}

function renderFromVenue(permissions: TransportHandler) {
  let refreshCount = 0;
  transport.setHandler((request) => {
    switch (request.url) {
      case '/auth/csrf':
        return { status: 200, data: { csrfToken: 'csrf' } };
      case '/auth/refresh':
        refreshCount++;
        return { status: 200, data: { ...session, accessToken: refreshCount === 1 ? 'initial' : 'renewed' } };
      case '/auth/login':
        return { status: 200, data: { ...session, accessToken: 'signed-in-again' } };
      case '/auth/providers':
        return { status: 200, data: { google: false } };
      case '/auth/me/permissions':
        return permissions(request);
      default:
        throw new Error(`Solicitud inesperada: ${request.url}`);
    }
  });

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  client.setQueryData(['private'], 'datos de la cuenta');
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[from]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route
                path="/panel/:establishmentId"
                element={<PermissionRoute permission="space:read" />}
              >
                <Route path="espacios" element={<Destination />} />
              </Route>
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return client;
}

describe('PermissionRoute en modo estricto', () => {
  it('tras un 401 definitivo permite iniciar sesión de nuevo y volver al enlace de la sede', async () => {
    rememberPermissions({ ...snapshot, version: 'private-cache', establishmentId: null });
    const client = renderFromVenue(({ headers }) =>
      headers.get('Authorization') === 'Bearer signed-in-again'
        ? { status: 200, data: snapshot }
        : { status: 401 },
    );

    const submit = await screen.findByRole('button', { name: 'Iniciar sesión' });
    const permissionRequests = () =>
      transport.requests.filter(({ url }) => url === '/auth/me/permissions');
    expect(permissionRequests().map(({ headers }) => headers.get('Authorization')))
      .toEqual(['Bearer initial', 'Bearer renewed']);
    expect(client.getQueryData(['private'])).toBeUndefined();
    expect(readPermissionsCache()).toBeUndefined();

    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'player@example.test' } });
    fireEvent.change(screen.getByLabelText('Contraseña', { exact: true }), { target: { value: 'una-clave-de-prueba' } });
    fireEvent.click(submit);

    expect(await screen.findByText(from)).toBeTruthy();
    expect(permissionRequests().at(-1)?.headers.get('Authorization')).toBe('Bearer signed-in-again');
  });

  it('conserva la sesión si el refresh recupera los permisos', async () => {
    const client = renderFromVenue(({ headers }) =>
      headers.get('Authorization') === 'Bearer renewed'
        ? { status: 200, data: snapshot }
        : { status: 401 },
    );

    expect(await screen.findByText(from)).toBeTruthy();
    expect(client.getQueryData(['private'])).toBe('datos de la cuenta');
  });

  it('muestra una denegación de acceso 403 sin cerrar la sesión', async () => {
    const client = renderFromVenue(() => ({
      status: 403,
      data: { code: 'FORBIDDEN', message: 'Acceso denegado a esta sede.' },
    }));

    expect((await screen.findByRole('alert')).textContent).toContain('Acceso denegado a esta sede.');
    expect(screen.queryByText(from)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Iniciar sesión' })).toBeNull();
    expect(client.getQueryData(['private'])).toBe('datos de la cuenta');
  });
});
