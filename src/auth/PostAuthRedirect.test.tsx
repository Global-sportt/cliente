/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPermissionsCache, readPermissionsCache, rememberPermissions } from '../api/permissionsCache';
import { installTransport, type TransportHandler } from '../api/testTransport';
import type { AuthSession } from '../api/types';
import { RegisterEstablishmentPage } from '../pages/RegisterEstablishmentPage';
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

function renderOnboarding(pathname = '/login', state?: { from?: string; fromAddVenue?: boolean }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0, gcTime: Infinity } },
  });
  client.setQueryData(['private'], 'account data');
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[{ pathname, state }]}>
          <Routes>
            <Route path="/login" element={<LoginDestination />} />
            <Route path={CREATE_ESTABLISHMENT_PATH} element={<RegisterEstablishmentPage />} />
            <Route path="/panel" element={<p>panel general</p>} />
            <Route path="/panel/reservas" element={<p>reservas solicitadas</p>} />
            <Route path="/panel/:establishmentId/espacios" element={<TenantDestination />} />
            <Route path="/panel/:establishmentId/recaudo" element={<TenantDestination />} />
            <Route path="/cuenta" element={<p>cuenta solicitada</p>} />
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
    respond(() => ({ status }), { rejectRefresh: true });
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

  it('redirige a onboarding sin sedes', async () => {
    respond(() => ({ status: 200, data: [] }));
    renderOnboarding();
    expect(await screen.findByRole('button', { name: 'Crear establecimiento' })).toBeTruthy();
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

  it('conserva la ruta del panel para un operador autorizado sin membresías', async () => {
    respond(() => ({ status: 200, data: [] }), { masterStatus: 200 });
    renderOnboarding('/login', { from: '/panel/reservas' });
    expect(await screen.findByText('reservas solicitadas')).toBeTruthy();
  });

  it('reintenta la comprobación maestra y conserva la ruta aunque fallen las membresías', async () => {
    respond(() => ({ status: 500 }), { masterStatus: 503 });
    renderOnboarding('/login', { from: '/PANEL/reservas' });
    expect(await screen.findByRole('heading', { name: 'No pudimos comprobar tu acceso al panel' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Crear establecimiento' })).toBeNull();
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

  it.each(['espacios', 'recaudo'])('devuelve el enlace de %s al guardián de la sede', async (section) => {
    respond(() => ({ status: 200, data: [{ ...owner, groups: ['player'] }] }));
    const from = `/panel/e1/${section}?vista=detalle`;
    renderOnboarding('/login', { from });

    expect(await screen.findByText(from)).toBeTruthy();
    expect(transport.requests.some(({ url }) =>
      url === '/me/establishments' || url === '/admin/users',
    )).toBe(false);
  });

  it('redirige a onboarding cuando la API confirma que no hay acceso maestro', async () => {
    respond(() => ({ status: 200, data: [] }), { masterStatus: 403 });
    renderOnboarding('/login', { from: '/panel/reservas' });
    expect(await screen.findByRole('button', { name: 'Crear establecimiento' })).toBeTruthy();
  });

  it('permite entrar a la cuenta sin consultar membresías', async () => {
    respond(() => ({ status: 500 }));
    renderOnboarding('/login', { from: '/cuenta' });
    expect(await screen.findByText('cuenta solicitada')).toBeTruthy();
    expect(transport.requests.some(({ url }) => url === '/me/establishments')).toBe(false);
  });
});

function fillEstablishmentForm() {
  for (const [label, value] of [
    [/Nombre del establecimiento/i, 'Cancha Norte'],
    [/Dirección/i, 'Calle 10'],
    [/Ciudad/i, 'Bogotá'],
    [/Teléfono de contacto/i, '+57 601 555 0101'],
    [/Llave de transferencias/i, 'referencia bancaria'],
  ] as const) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}

describe('RegisterEstablishmentPage', () => {
  it('espera una consulta correcta antes de mostrar el formulario de alta inicial', async () => {
    respond(() => ({ status: 500 }));
    renderOnboarding(CREATE_ESTABLISHMENT_PATH);
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    expect(screen.queryByRole('button', { name: 'Crear establecimiento' })).toBeNull();
    respond(() => ({ status: 200, data: [owner] }));
    fireEvent.click(retry);
    expect(await screen.findByText('panel general')).toBeTruthy();
  });

  it('permite añadir una sede desde el panel ante un error temporal de lectura', async () => {
    respond(() => ({ status: 500 }));
    renderOnboarding(CREATE_ESTABLISHMENT_PATH, { fromAddVenue: true });
    expect(await screen.findByRole('button', { name: 'Crear establecimiento' })).toBeTruthy();
  });

  it.each([true, false])('recupera el alta con la misma clave tras un fallo (nuevo montaje: %s)', async (reload) => {
    let originalKey: string | undefined;
    respond(({ method, headers }) => {
      if (method === 'post') {
        const key = headers.get('Idempotency-Key');
        if (!originalKey) {
          originalKey = typeof key === 'string' ? key : undefined;
          return { error: 'network' };
        }
        return key === originalKey
          ? { status: 201, data: { ...owner, name: 'Sede confirmada por la API' } }
          : { status: 409 };
      }
      return { status: 200, data: [owner] };
    });
    renderOnboarding(CREATE_ESTABLISHMENT_PATH, { fromAddVenue: true });
    const create = await screen.findByRole('button', { name: 'Crear establecimiento' });
    fillEstablishmentForm();
    fireEvent.click(create);
    const retry = await screen.findByRole('button', { name: 'Reintentar el registro' });
    expect(screen.queryByRole('heading', { name: 'Establecimiento creado' })).toBeNull();
    expect(originalKey).toBe('establishment-onboarding-v1:cancha-norte');

    if (reload) {
      cleanup();
      renderOnboarding(CREATE_ESTABLISHMENT_PATH, { fromAddVenue: true });
      const resubmit = await screen.findByRole('button', { name: 'Crear establecimiento' });
      fillEstablishmentForm();
      fireEvent.click(resubmit);
    } else {
      fireEvent.click(retry);
    }
    expect(await screen.findByText('Sede confirmada por la API')).toBeTruthy();
    const submitRequests = transport.requests.filter(({ url, method }) =>
      url === '/me/establishments' && method === 'post',
    );
    expect(submitRequests.map(({ headers }) => headers.get('Idempotency-Key')))
      .toEqual([originalKey, originalKey]);
  });
});
