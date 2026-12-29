/** @vitest-environment jsdom */
import {
  from,
  session,
  makeHttp200CsrfToken,
  makeHttp200Response,
  makeHttp200Google,
  makeSetQueryData,
  makeRememberPermissions,
  makeHttp200Snapshot,
  makeHttp401Response,
  makeCorreoElectronicoInput,
  makeContrasenaInput,
  makeForbiddenError,
} from './mocks/PermissionRoute.strict.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearPermissionsCache, readPermissionsCache, rememberPermissions } from '../../src/api/permissionsCache';
import { installTransport, type TransportHandler } from '../api/mocks/testTransport.mock';

import { LoginPage } from '../../src/pages/LoginPage';
import { AuthProvider } from '../../src/auth/AuthProvider';
import { PermissionRoute, ProtectedRoute } from '../../src/auth/ProtectedRoute';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

vi.mock('../../src/auth/guardMode', () => ({ AUTHZ_GUARD_MODE: initialStateData.AUTHZ_GUARD_MODE, authzGuardEnabled: true }));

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
        return makeHttp200CsrfToken();
      case '/auth/refresh':
        refreshCount++;
        return { status: 200, data: { ...session, accessToken: refreshCount === 1 ? 'initial' : 'renewed' } };
      case '/auth/login':
        return makeHttp200Response();
      case '/auth/providers':
        return makeHttp200Google();
      case '/auth/me/permissions':
        return permissions(request);
      default:
        throw new Error(`Solicitud inesperada: ${request.url}`);
    }
  });

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  client.setQueryData(makeSetQueryData(), 'datos de la cuenta');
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
    rememberPermissions(makeRememberPermissions());
    const client = renderFromVenue(({ headers }) =>
      headers.get('Authorization') === 'Bearer signed-in-again'
        ? makeHttp200Snapshot()
        : makeHttp401Response(),
    );

    const submit = await screen.findByRole('button', { name: 'Iniciar sesión' });
    const permissionRequests = () =>
      transport.requests.filter(({ url }) => url === '/auth/me/permissions');
    expect(permissionRequests().map(({ headers }) => headers.get('Authorization')))
      .toEqual(['Bearer initial', 'Bearer renewed']);
    expect(client.getQueryData(makeSetQueryData())).toBeUndefined();
    expect(readPermissionsCache()).toBeUndefined();

    fireEvent.change(screen.getByLabelText('Correo electrónico'), makeCorreoElectronicoInput());
    fireEvent.change(screen.getByLabelText('Contraseña', { exact: true }), makeContrasenaInput());
    fireEvent.click(submit);

    expect(await screen.findByText(from)).toBeTruthy();
    expect(permissionRequests().at(-1)?.headers.get('Authorization')).toBe('Bearer signed-in-again');
  });

  it('conserva la sesión si el refresh recupera los permisos', async () => {
    const client = renderFromVenue(({ headers }) =>
      headers.get('Authorization') === 'Bearer renewed'
        ? makeHttp200Snapshot()
        : makeHttp401Response(),
    );

    expect(await screen.findByText(from)).toBeTruthy();
    expect(client.getQueryData(makeSetQueryData())).toBe('datos de la cuenta');
  });

  it('muestra una denegación de acceso 403 sin cerrar la sesión', async () => {
    const client = renderFromVenue(() => (makeForbiddenError()));

    expect((await screen.findByRole('alert')).textContent).toContain('Acceso denegado a esta sede.');
    expect(screen.queryByText(from)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Iniciar sesión' })).toBeNull();
    expect(client.getQueryData(makeSetQueryData())).toBe('datos de la cuenta');
  });
});
