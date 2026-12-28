/** @vitest-environment jsdom */
import {
  sampleData,
  makeHttp200CsrfToken,
  makeHttp401Response,
  makeHttp200Session,
  makeSetQueryData,
  makeFromAddVenue,
  makeNetworkError,
  makeHttp200Response,
  makeCases,
  makeAccountSuspendedError,
  makeRespond,
  makeRememberPermissions,
  makeHttp403Response,
  makeHttp200Response2,
  makeHttp200Response3,
  makeOnboardingInput,
  makeCases2,
  makeRespond2,
  makeHttp500Response,
  makeRespond3,
  makeOnboardingInput2,
  makeCases3,
  makeRespond4,
  makeCases4,
  makeCases5,
  makeCases6,
} from './mocks/PostAuthRedirect.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPermissionsCache, readPermissionsCache, rememberPermissions } from '../../src/api/permissionsCache';
import { installTransport, type TransportHandler } from '../api/mocks/testTransport.mock';

import { CreateEstablishmentPage } from '../../src/pages/CreateEstablishmentPage';
import { AuthProvider, useAuth } from '../../src/auth/AuthProvider';
import { CREATE_ESTABLISHMENT_PATH } from '../../src/auth/managedEstablishments';
import { PostAuthRedirect } from '../../src/auth/PostAuthRedirect';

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

function respond(getMemberships: TransportHandler, { rejectRefresh = false, masterStatus = 403 } = {}) {
  let refreshCount = 0;
  transport.setHandler((request) => {
    switch (request.url) {
      case '/auth/csrf':
        return makeHttp200CsrfToken();
      case '/auth/refresh':
        refreshCount++;
        return rejectRefresh && refreshCount > 1
          ? makeHttp401Response()
          : makeHttp200Session();
      case '/me/establishments':
        return getMemberships(request);
      case '/admin/users':
        return { status: masterStatus, data: masterStatus === 200 ? [] : undefined };
      default:
        throw new Error(`Solicitud inesperada: ${request.method} ${request.url}`);
    }
  });
}

function LoginDestination() {
  const { status, user } = useAuth();
  if (status === 'authenticated') return <PostAuthRedirect />;
  return status === 'anonymous' && !user ? <p>formulario de inicio de sesión</p> : null;
}

function TenantDestination() {
  const { pathname, search } = useLocation();
  return <p>{pathname}{search}</p>;
}

function HistoryBack() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate(-1)}>Atrás</button>;
}

function renderOnboarding(pathname = '/login', state?: { from?: string; fromAddVenue?: boolean }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0, gcTime: Infinity } },
  });
  client.setQueryData(makeSetQueryData(), 'account data');
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[{ pathname, state }]}>
          <HistoryBack />
          <Routes>
            <Route path="/login" element={<LoginDestination />} />
            <Route path={CREATE_ESTABLISHMENT_PATH} element={<CreateEstablishmentPage />} />
            <Route path="/panel" element={(
              <>
                <p>panel general</p>
                <Link to={CREATE_ESTABLISHMENT_PATH} state={makeFromAddVenue()}>Agregar establecimiento</Link>
              </>
            )} />
            <Route path="/panel/reservas" element={<p>reservas solicitadas</p>} />
            <Route path="/panel/:establishmentId/espacios" element={<TenantDestination />} />
            <Route path="/panel/:establishmentId/recaudo" element={<TenantDestination />} />
            <Route path="/cuenta" element={<TenantDestination />} />
            <Route path="/eventos-publicos" element={<TenantDestination />} />
            <Route path="/eventos-publicos/:eventId" element={<TenantDestination />} />
            <Route path="/" element={<p>inicio de jugador</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return client;
}

describe('PostAuthRedirect', () => {
  it('reintenta un fallo de red y navega cuando se recupera la consulta', async () => {
    respond(() => (makeNetworkError()));
    renderOnboarding();
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    expect(transport.requests.filter(({ url }) => url === '/me/establishments')).toHaveLength(2);
    respond(() => (makeHttp200Response()));
    fireEvent.click(retry);
    expect(await screen.findByText('panel general')).toBeTruthy();
  });

  it.each(makeCases())('limpia usuario y cachés tras un %s definitivo de membresías', async (status) => {
    respond(() => ({ status, data: status === 403 ? makeAccountSuspendedError() : undefined }), makeRespond());
    rememberPermissions(makeRememberPermissions());
    const client = renderOnboarding();
    expect(await screen.findByText('formulario de inicio de sesión')).toBeTruthy();
    expect(transport.requests.filter(({ url }) => url === '/auth/refresh')).toHaveLength(status === 401 ? 2 : 1);
    expect(client.getQueryData(makeSetQueryData())).toBeUndefined();
    expect(readPermissionsCache()).toBeUndefined();
  });

  it('mantiene la sesión cuando solo se deniega la lectura de membresías', async () => {
    respond(() => (makeHttp403Response()));
    const client = renderOnboarding();
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    expect(client.getQueryData(makeSetQueryData())).toBe('account data');
    expect(screen.queryByText('formulario de inicio de sesión')).toBeNull();

    respond(() => (makeHttp200Response()));
    fireEvent.click(retry);
    expect(await screen.findByText('panel general')).toBeTruthy();
  });

  it('redirige a onboarding sin sedes', async () => {
    respond(() => (makeHttp200Response2()));
    renderOnboarding();
    expect(await screen.findByRole('button', { name: 'Crear sede' })).toBeTruthy();
  });

  it('redirige al inicio para jugadores', async () => {
    respond(() => (makeHttp200Response3()));
    renderOnboarding();
    expect(await screen.findByText('inicio de jugador')).toBeTruthy();
  });

  it('conserva la ruta de reservas solicitada por un propietario', async () => {
    respond(() => (makeHttp200Response()));
    renderOnboarding(sampleData.loginRoute, makeOnboardingInput());
    expect(await screen.findByText('reservas solicitadas')).toBeTruthy();
    expect(transport.requests.some(({ url }) => url === '/admin/users')).toBe(false);
  });

  it.each(makeCases2())(
    'conserva %s para un operador autorizado sin membresías', async (from) => {
      respond(() => (makeHttp200Response2()), makeRespond2());
      renderOnboarding(sampleData.loginRoute, { from });
      expect(await screen.findByText('reservas solicitadas')).toBeTruthy();
    },
  );

  it('reintenta la comprobación maestra y conserva la ruta aunque fallen las membresías', async () => {
    respond(() => (makeHttp500Response()), makeRespond3());
    renderOnboarding(sampleData.loginRoute, makeOnboardingInput2());
    expect(await screen.findByRole('heading', { name: 'No pudimos comprobar tu acceso al panel' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Crear sede' })).toBeNull();
    respond(() => (makeHttp500Response()), makeRespond2());
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('reservas solicitadas')).toBeTruthy();
  });

  it('reintenta ambas consultas y entra al panel cuando se recuperan las membresías', async () => {
    respond(() => (makeHttp500Response()), makeRespond3());
    renderOnboarding(sampleData.loginRoute, makeOnboardingInput());
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    const masterAttempts = transport.requests.filter(({ url }) => url === '/admin/users').length;

    respond(() => (makeHttp200Response()), makeRespond3());
    fireEvent.click(retry);

    expect(await screen.findByText('reservas solicitadas')).toBeTruthy();
    expect(transport.requests.filter(({ url }) => url === '/admin/users').length).toBeGreaterThan(masterAttempts);
  });

  it.each(makeCases3())(
    'devuelve el enlace de %s al guardián de la sede', async (path) => {
      respond(() => (makeHttp200Response3()));
      const from = `${path}?vista=detalle`;
      renderOnboarding(sampleData.loginRoute, { from });

      expect(await screen.findByText(from.replace(/\/{2,}(?=\?)/, '/'))).toBeTruthy();
      expect(transport.requests.some(({ url }) =>
        url === '/me/establishments' || url === '/admin/users',
      )).toBe(false);
    },
  );

  it('redirige a onboarding cuando la API confirma que no hay acceso maestro', async () => {
    respond(() => (makeHttp200Response2()), makeRespond4());
    renderOnboarding(sampleData.loginRoute, makeOnboardingInput());
    expect(await screen.findByRole('button', { name: 'Crear sede' })).toBeTruthy();
  });

  it.each(makeCases4())(
    'conserva %s sin consultar membresías', async (from) => {
      respond(() => (makeHttp500Response()));
      renderOnboarding(sampleData.loginRoute, { from });
      expect(await screen.findByText(from.replace(/\/{2,}(?=\?)/, '/'))).toBeTruthy();
      expect(transport.requests.some(({ url }) => url === '/me/establishments')).toBe(false);
    },
  );

  it.each(makeCases5())(
    'vuelve al evento público %s tras el login aunque la cuenta no tenga sedes',
    async (from) => {
      // Sin la ruta en la lista de retorno, un jugador nuevo acabaría en el
      // alta de sede en vez de en el evento desde el que pidió entrar.
      respond(() => (makeHttp200Response2()));
      renderOnboarding(sampleData.loginRoute, { from });

      expect(await screen.findByText(from)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Crear sede' })).toBeNull();
    },
  );

  it.each(makeCases6())(
    'no sigue el destino externo %s que llega en el estado de navegación',
    async (from) => {
      // El callback de Google pasa `from` por la URL: una ruta que el navegador
      // resuelve contra otro host no puede ser el destino del login. Con
      // membresías activas el destino por defecto es el panel.
      respond(() => (makeHttp200Response()));
      renderOnboarding(sampleData.loginRoute, { from });

      expect(await screen.findByText('panel general')).toBeTruthy();
    },
  );
});

describe('CreateEstablishmentPage', () => {
  it('vuelve al alta con returnTo del login aunque la cuenta ya tenga sedes', async () => {
    respond(() => (makeHttp200Response()));
    renderOnboarding(sampleData.loginRoute, { from: CREATE_ESTABLISHMENT_PATH });

    expect(await screen.findByRole('button', { name: 'Crear sede' })).toBeTruthy();
    expect(screen.getByText('Cancha Norte')).toBeTruthy();
    expect(screen.getByText('Propietario')).toBeTruthy();
    expect(screen.queryByText('panel general')).toBeNull();
  });

  it('muestra el alta aunque falle la lectura de membresías', async () => {
    respond(() => (makeHttp500Response()));
    renderOnboarding(CREATE_ESTABLISHMENT_PATH);

    expect(await screen.findByRole('button', { name: 'Crear sede' })).toBeTruthy();
    expect(
      await screen.findByText('No pudimos cargar tus roles y sedes.'),
    ).toBeTruthy();
  });
});
