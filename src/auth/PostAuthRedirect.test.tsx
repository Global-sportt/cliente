/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '../api/client';
import { clearPermissionsCache, readPermissionsCache, rememberPermissions } from '../api/permissionsCache';
import { installTransport, type TransportHandler, type TransportReply } from '../api/testTransport';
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
            <Route path={CREATE_ESTABLISHMENT_PATH} element={<RegisterEstablishmentPage />} />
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
    expect(await screen.findByRole('button', { name: 'Crear establecimiento' })).toBeTruthy();
  });

  it.each(['/cuenta', '/cuenta?origen=correo', '/CUENTA/?origen=correo', '/cuenta//?origen=correo'])(
    'conserva %s sin consultar membresías', async (from) => {
      respond(() => ({ status: 500 }));
      renderOnboarding('/login', { from });
      expect(await screen.findByText(from.replace(/\/{2,}(?=\?)/, '/'))).toBeTruthy();
      expect(transport.requests.some(({ url }) => url === '/me/establishments')).toBe(false);
    },
  );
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

  it.each([true, false])('muestra la confirmación al volver al formulario (antes del 201: %s)', async (returnBeforeResponse) => {
    let finishCreation!: (reply: TransportReply) => void;
    const reply = new Promise<TransportReply>((resolve) => { finishCreation = resolve; });
    let markSent!: () => void;
    const sent = new Promise<void>((resolve) => { markSent = resolve; });
    respond(({ method }) => {
      if (method !== 'post') return { status: 200, data: [owner] };
      markSent();
      return reply;
    });

    renderOnboarding('/panel');
    fireEvent.click(await screen.findByRole('link', { name: 'Agregar establecimiento' }));
    fillEstablishmentForm();
    fireEvent.click(screen.getByRole('button', { name: 'Crear establecimiento' }));
    await sent;
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));
    expect(screen.getByText('panel general')).toBeTruthy();

    if (returnBeforeResponse) {
      fireEvent.click(screen.getByRole('link', { name: 'Agregar establecimiento' }));
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Enviando…' }).disabled).toBe(true);
      expect(screen.queryByRole('button', { name: 'Reintentar el registro' })).toBeNull();
    }
    await act(async () => { finishCreation({ status: 201, data: { ...owner, name: 'Sede confirmada al volver' } }); });
    if (!returnBeforeResponse) {
      fireEvent.click(screen.getByRole('link', { name: 'Agregar establecimiento' }));
    }
    expect(await screen.findByText('Sede confirmada al volver')).toBeTruthy();
    expect(transport.requests.filter(({ method, url }) =>
      method === 'post' && url === '/me/establishments',
    )).toHaveLength(1);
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
      fireEvent.click(screen.getByRole('link', { name: 'Salir del formulario' }));
      expect(await screen.findByText('panel general')).toBeTruthy();
      cleanup();
      renderOnboarding(CREATE_ESTABLISHMENT_PATH, { fromAddVenue: true });
      fireEvent.click(await screen.findByRole('button', { name: 'Reintentar el registro' }));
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

  it('recupera un alta enviada antes del cambio de cuenta solo para quien la inició', async () => {
    const original = { ...session, accessToken: 'original-token', user: { ...session.user, id: 'original', email: 'original@example.com' } };
    const next = { ...session, accessToken: 'next-token', user: { ...session.user, id: 'next', email: 'next@example.com' } };
    let finishCreation!: (reply: TransportReply) => void;
    const firstReply = new Promise<TransportReply>((resolve) => { finishCreation = resolve; });
    let markSent!: () => void;
    const sent = new Promise<void>((resolve) => { markSent = resolve; });
    const created = { ...owner, name: 'Sede recuperada' };
    let firstSubmission = true;

    transport.setHandler(({ url, method, data }) => {
      if (url === '/auth/csrf') return { status: 200, data: { csrfToken: 'csrf' } };
      if (url === '/auth/refresh') return { status: 200, data: original };
      if (url === '/auth/login') {
        return { status: 200, data: JSON.parse(data).email === next.user.email ? next : original };
      }
      if (url === '/me/establishments' && method === 'get') return { status: 200, data: [] };
      if (url === '/me/establishments' && firstSubmission) {
        firstSubmission = false;
        markSent();
        return firstReply;
      }
      if (url === '/me/establishments') return { status: 201, data: created };
      throw new Error(`Solicitud inesperada: ${method} ${url}`);
    });

    renderOnboarding(CREATE_ESTABLISHMENT_PATH);
    const create = await screen.findByRole('button', { name: 'Crear establecimiento' });
    fillEstablishmentForm();
    fireEvent.click(create);
    await sent;
    expect(await screen.findByRole('button', { name: 'Enviando…' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Cancelar' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Salir del formulario' })).toBeNull();
    await act(async () => { await login(next.user.email, 'password'); });
    await act(async () => { finishCreation({ status: 201, data: created }); });

    expect(await screen.findByRole('button', { name: 'Crear establecimiento' })).toBeTruthy();
    expect(screen.queryByDisplayValue('referencia bancaria')).toBeNull();
    expect(screen.queryByText(created.name)).toBeNull();

    await act(async () => { await login(original.user.email, 'password'); });
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar el registro' }));
    expect(await screen.findByText(created.name)).toBeTruthy();

    const posts = transport.requests.filter(({ url, method }) => url === '/me/establishments' && method === 'post');
    expect(posts).toHaveLength(2);
    expect(posts.map(({ headers }) => headers.get('Authorization'))).toEqual(['Bearer original-token', 'Bearer original-token']);
    expect(posts[1].data).toBe(posts[0].data);
    expect(posts[1].headers.get('Idempotency-Key')).toBe(posts[0].headers.get('Idempotency-Key'));
  });
});
