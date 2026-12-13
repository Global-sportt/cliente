/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPermissionsCache, readPermissionsCache, rememberPermissions } from '../api/permissionsCache';
import { installTransport, type TransportHandler } from '../api/testTransport';
import type { AuthSession } from '../api/types';
import { CreateEstablishmentPage } from '../pages/CreateEstablishmentPage';
import { AuthProvider, useAuth } from './AuthProvider';
import { CREATE_ESTABLISHMENT_PATH } from './managedEstablishments';
import { PostAuthRedirect } from './PostAuthRedirect';
import { PREVIEW_USER } from './routePreview';

const owner = { id: 'e1', name: 'Cancha Norte', slug: 'cancha-norte', status: 'active', groups: ['owner'] };
const session: AuthSession = {
  accessToken: 'active-token',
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

function respond(getMemberships: TransportHandler, { rejectRefresh = false, masterStatus = 403 } = {}) {
  let refreshCount = 0;
  transport.setHandler((request) => {
    switch (request.url) {
      case '/auth/csrf':
        return { status: 200, data: { csrfToken: 'csrf' } };
      case '/auth/refresh':
        refreshCount++;
        return rejectRefresh && refreshCount > 1
          ? { status: 401 }
          : { status: 200, data: session };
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
  client.setQueryData(['private'], 'account data');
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
                <Link to={CREATE_ESTABLISHMENT_PATH} state={{ fromAddVenue: true }}>Agregar establecimiento</Link>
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
    respond(() => ({ error: 'network' }));
    renderOnboarding();
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    expect(transport.requests.filter(({ url }) => url === '/me/establishments')).toHaveLength(2);
    respond(() => ({ status: 200, data: [owner] }));
    fireEvent.click(retry);
    expect(await screen.findByText('panel general')).toBeTruthy();
  });

  it.each([401, 403])('limpia usuario y cachés tras un %s definitivo de membresías', async (status) => {
    respond(() => ({ status, data: status === 403 ? { code: 'ACCOUNT_SUSPENDED' } : undefined }), { rejectRefresh: true });
    rememberPermissions({
      version: 'test',
      establishmentId: null,
      role: 'owner',
      membershipStatus: 'active',
      isPlatformAdmin: false,
      permissions: {},
    });
    const client = renderOnboarding();
    expect(await screen.findByText('formulario de inicio de sesión')).toBeTruthy();
    expect(transport.requests.filter(({ url }) => url === '/auth/refresh')).toHaveLength(status === 401 ? 2 : 1);
    expect(client.getQueryData(['private'])).toBeUndefined();
    expect(readPermissionsCache()).toBeUndefined();
  });

  it('mantiene la sesión cuando solo se deniega la lectura de membresías', async () => {
    respond(() => ({ status: 403 }));
    const client = renderOnboarding();
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    expect(client.getQueryData(['private'])).toBe('account data');
    expect(screen.queryByText('formulario de inicio de sesión')).toBeNull();

    respond(() => ({ status: 200, data: [owner] }));
    fireEvent.click(retry);
    expect(await screen.findByText('panel general')).toBeTruthy();
  });

  it('redirige a onboarding sin sedes', async () => {
    respond(() => ({ status: 200, data: [] }));
    renderOnboarding();
    expect(await screen.findByRole('button', { name: 'Crear sede' })).toBeTruthy();
  });

  it('redirige al inicio para jugadores', async () => {
    respond(() => ({ status: 200, data: [{ ...owner, groups: ['player'] }] }));
    renderOnboarding();
    expect(await screen.findByText('inicio de jugador')).toBeTruthy();
  });

  it('conserva la ruta de reservas solicitada por un propietario', async () => {
    respond(() => ({ status: 200, data: [owner] }));
    renderOnboarding('/login', { from: '/panel/reservas' });
    expect(await screen.findByText('reservas solicitadas')).toBeTruthy();
    expect(transport.requests.some(({ url }) => url === '/admin/users')).toBe(false);
  });

  it.each(['/panel/reservas', '/p%61nel/reservas?origen=correo'])(
    'conserva %s para un operador autorizado sin membresías', async (from) => {
      respond(() => ({ status: 200, data: [] }), { masterStatus: 200 });
      renderOnboarding('/login', { from });
      expect(await screen.findByText('reservas solicitadas')).toBeTruthy();
    },
  );

  it('reintenta la comprobación maestra y conserva la ruta aunque fallen las membresías', async () => {
    respond(() => ({ status: 500 }), { masterStatus: 503 });
    renderOnboarding('/login', { from: '/PANEL/reservas' });
    expect(await screen.findByRole('heading', { name: 'No pudimos comprobar tu acceso al panel' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Crear sede' })).toBeNull();
    respond(() => ({ status: 500 }), { masterStatus: 200 });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('reservas solicitadas')).toBeTruthy();
  });

  it('reintenta ambas consultas y entra al panel cuando se recuperan las membresías', async () => {
    respond(() => ({ status: 500 }), { masterStatus: 503 });
    renderOnboarding('/login', { from: '/panel/reservas' });
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    const masterAttempts = transport.requests.filter(({ url }) => url === '/admin/users').length;

    respond(() => ({ status: 200, data: [owner] }), { masterStatus: 503 });
    fireEvent.click(retry);

    expect(await screen.findByText('reservas solicitadas')).toBeTruthy();
    expect(transport.requests.filter(({ url }) => url === '/admin/users').length).toBeGreaterThan(masterAttempts);
  });

  it.each(['/panel/e1/espacios', '/panel/e1/recaudo', '/p%61nel/e1/espacios//'])(
    'devuelve el enlace de %s al guardián de la sede', async (path) => {
      respond(() => ({ status: 200, data: [{ ...owner, groups: ['player'] }] }));
      const from = `${path}?vista=detalle`;
      renderOnboarding('/login', { from });

      expect(await screen.findByText(from.replace(/\/{2,}(?=\?)/, '/'))).toBeTruthy();
      expect(transport.requests.some(({ url }) =>
        url === '/me/establishments' || url === '/admin/users',
      )).toBe(false);
    },
  );

  it('redirige a onboarding cuando la API confirma que no hay acceso maestro', async () => {
    respond(() => ({ status: 200, data: [] }), { masterStatus: 403 });
    renderOnboarding('/login', { from: '/panel/reservas' });
    expect(await screen.findByRole('button', { name: 'Crear sede' })).toBeTruthy();
  });

  it.each(['/cuenta', '/cuenta?origen=correo', '/CUENTA/?origen=correo', '/cuenta//?origen=correo'])(
    'conserva %s sin consultar membresías', async (from) => {
      respond(() => ({ status: 500 }));
      renderOnboarding('/login', { from });
      expect(await screen.findByText(from.replace(/\/{2,}(?=\?)/, '/'))).toBeTruthy();
      expect(transport.requests.some(({ url }) => url === '/me/establishments')).toBe(false);
    },
  );

  it.each(['/eventos-publicos', '/eventos-publicos/ev-1?utm=correo'])(
    'vuelve al evento público %s tras el login aunque la cuenta no tenga sedes',
    async (from) => {
      // Sin la ruta en la lista de retorno, un jugador nuevo acabaría en el
      // alta de sede en vez de en el evento desde el que pidió entrar.
      respond(() => ({ status: 200, data: [] }));
      renderOnboarding('/login', { from });

      expect(await screen.findByText(from)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Crear sede' })).toBeNull();
    },
  );

  it.each(['//evil.test/panel', '/..//evil.test', '/\\evil.test/panel'])(
    'no sigue el destino externo %s que llega en el estado de navegación',
    async (from) => {
      // El callback de Google pasa `from` por la URL: una ruta que el navegador
      // resuelve contra otro host no puede ser el destino del login. Con
      // membresías activas el destino por defecto es el panel.
      respond(() => ({ status: 200, data: [owner] }));
      renderOnboarding('/login', { from });

      expect(await screen.findByText('panel general')).toBeTruthy();
    },
  );
});

describe('CreateEstablishmentPage', () => {
  it('vuelve al alta con returnTo del login aunque la cuenta ya tenga sedes', async () => {
    respond(() => ({ status: 200, data: [owner] }));
    renderOnboarding('/login', { from: CREATE_ESTABLISHMENT_PATH });

    expect(await screen.findByRole('button', { name: 'Crear sede' })).toBeTruthy();
    expect(screen.getByText('Cancha Norte')).toBeTruthy();
    expect(screen.getByText('Propietario')).toBeTruthy();
    expect(screen.queryByText('panel general')).toBeNull();
  });

  it('muestra el alta aunque falle la lectura de membresías', async () => {
    respond(() => ({ status: 500 }));
    renderOnboarding(CREATE_ESTABLISHMENT_PATH);

    expect(await screen.findByRole('button', { name: 'Crear sede' })).toBeTruthy();
    expect(
      await screen.findByText('No pudimos cargar tus roles y sedes.'),
    ).toBeTruthy();
  });
});
