/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from './api/types';
import { installTransport, type TransportHandler } from './api/testTransport';
import { clearPermissionsCache } from './api/permissionsCache';
import { PREVIEW_USER } from './auth/routePreview';

/**
 * Rutas reales del panel con el guard en modo estricto (el de producción).
 *
 * Se sustituye solo el transporte HTTP: los guardas, el menú, `App` y el
 * provider de sesión son los reales. Así se comprueba de una vez lo que el
 * slice por separado no ve: que el menú, la URL directa y la pantalla usen la
 * misma sede y la misma decisión de permiso + capacidad.
 */

vi.mock('./auth/guardMode', () => ({
  AUTHZ_GUARD_MODE: 'strict',
  authzGuardEnabled: true,
}));
vi.mock('./pages/LoginPage', () => ({ LoginPage: () => <p>pantalla de login</p> }));
vi.mock('./pages/HomePage', () => ({ HomePage: () => <p>perfil personal</p> }));
vi.mock('./pages/dashboard/EventosPage', () => ({
  EventosPage: () => <p>pantalla de eventos</p>,
}));
vi.mock('./pages/dashboard/EventoDetallePage', () => ({
  EventoDetallePage: () => <p>detalle de evento</p>,
}));
vi.mock('./pages/dashboard/NoticiasPage', () => ({
  NoticiasPage: () => <p>pantalla de noticias</p>,
}));
vi.mock('./pages/dashboard/PasswordsPage', () => ({
  PasswordsPage: () => <p>pantalla de contraseñas</p>,
}));
vi.mock('./pages/dashboard/MasterPlansPage', () => ({
  MasterPlansPage: () => <p>pantalla de planes del maestro</p>,
}));

import App from './App';
import { AuthProvider } from './auth/AuthProvider';

const state = vi.hoisted(() => ({
  auth: 'authenticated' as 'authenticated' | 'anonymous',
  master: false,
  permissions: {} as Record<string, string>,
  capabilities: null as null | { status: number; data?: unknown },
  venues: [] as Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    groups: string[];
  }>,
}));

const venue = {
  id: 'e1',
  name: 'Sede Norte',
  slug: 'sede-norte',
  status: 'active',
  groups: ['owner'],
};

const session: AuthSession = {
  accessToken: 'initial',
  tokenType: 'Bearer',
  expiresIn: 900,
  accessTokenExpiresAt: '2026-12-11T00:00:00Z',
  user: PREVIEW_USER,
};

const capabilitiesWith = (...codes: string[]) => ({
  establishmentId: 'e1',
  plan: { id: 'premium', name: 'Premium' },
  permissions: {},
  capabilities: codes,
});

let transport: ReturnType<typeof installTransport>;

const handler: TransportHandler = (request) => {
  switch (request.url) {
    case '/auth/csrf':
      return { status: 200, data: { csrfToken: 'csrf' } };
    case '/auth/refresh':
      return state.auth === 'authenticated'
        ? { status: 200, data: session }
        : { status: 401 };
    case '/auth/providers':
      return { status: 200, data: { google: false } };
    case '/auth/me/permissions':
      return {
        status: 200,
        data: {
          version: `v-${Object.keys(state.permissions).sort().join('.')}`,
          establishmentId: 'e1',
          role: 'owner',
          membershipStatus: 'active',
          isPlatformAdmin: false,
          permissions: state.permissions,
        },
      };
    case '/me/establishments':
      return { status: 200, data: state.venues };
    case '/establishments/e1/spaces':
      return { status: 200, data: [] };
    case '/establishments/e1/capabilities':
      return state.capabilities ?? { status: 404 };
    case '/admin/users':
      return state.master
        ? {
            status: 200,
            data: [{ id: 'u-master', email: 'maestra@test', displayName: 'Maestra' }],
          }
        : { status: 403, data: { code: 'FORBIDDEN', message: 'Solo el maestro.' } };
    default:
      throw new Error(`Solicitud inesperada: ${request.url}`);
  }
};

beforeEach(() => {
  vi.stubEnv('VITE_ROUTES_UNPROTECTED', '0');
  state.auth = 'authenticated';
  state.master = false;
  state.permissions = { 'establishment:read': 'establishment', 'eventos:read': 'establishment' };
  state.capabilities = { status: 200, data: capabilitiesWith('eventos.gestionar', 'noticias.crear') };
  state.venues = [venue];
  transport = installTransport(handler);
});

afterEach(() => {
  cleanup();
  transport.restore();
  clearPermissionsCache();
  vi.unstubAllEnvs();
});

function renderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('rutas del panel con permiso y capacidad de la sede', () => {
  it('monta Eventos y lo muestra en el menú con la capacidad de la sede', async () => {
    renderAt('/panel/eventos');

    expect(await screen.findByText('pantalla de eventos')).toBeTruthy();
    expect(screen.getByRole('link', { name: /^Eventos$/ })).toBeTruthy();
  });

  it('no monta Eventos ni lo pinta en el menú cuando la sede no tiene la capacidad', async () => {
    state.capabilities = { status: 200, data: capabilitiesWith('noticias.crear') };

    renderAt('/panel/eventos');

    expect(
      await screen.findByRole('heading', { name: 'Tu plan no incluye esta función' }),
    ).toBeTruthy();
    expect(screen.getByText('Eventos deportivos')).toBeTruthy();
    expect(screen.queryByText('eventos.gestionar')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Ver planes y mejorar' }).getAttribute('href'),
    ).toBe('/panel/planes');
    expect(screen.queryByText('pantalla de eventos')).toBeNull();
    expect(screen.queryByRole('link', { name: /^Eventos$/ })).toBeNull();
    // El resto del panel sigue disponible: la denegación es solo de esa función.
    expect(screen.getByRole('link', { name: /^Noticias$/ })).toBeTruthy();
  });

  it('no monta Eventos sin la clave eventos:read aunque el plan la incluya', async () => {
    state.permissions = { 'establishment:read': 'establishment' };

    renderAt('/panel/eventos');

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para esta pantalla' }),
    ).toBeTruthy();
    expect(screen.queryByText('pantalla de eventos')).toBeNull();
  });

  it('aplica la capacidad a la URL directa del detalle de evento', async () => {
    state.capabilities = { status: 200, data: capabilitiesWith() };

    renderAt('/panel/eventos/c1');

    expect(
      await screen.findByRole('heading', { name: 'Tu plan no incluye esta función' }),
    ).toBeTruthy();
    expect(screen.queryByText('detalle de evento')).toBeNull();
  });

  it('gobierna Noticias con noticias.crear', async () => {
    state.capabilities = { status: 200, data: capabilitiesWith('eventos.gestionar') };

    renderAt('/panel/noticias');

    expect(
      await screen.findByRole('heading', { name: 'Tu plan no incluye esta función' }),
    ).toBeTruthy();
    expect(screen.getByText('Noticias de la sede')).toBeTruthy();
    expect(screen.queryByText('noticias.crear')).toBeNull();
    expect(screen.queryByText('pantalla de noticias')).toBeNull();
    expect(screen.queryByRole('link', { name: /^Noticias$/ })).toBeNull();
  });

  it('monta Noticias con la capacidad de la sede', async () => {
    state.capabilities = { status: 200, data: capabilitiesWith('noticias.crear') };

    renderAt('/panel/noticias');

    expect(await screen.findByText('pantalla de noticias')).toBeTruthy();
    expect(screen.getByRole('link', { name: /^Noticias$/ })).toBeTruthy();
  });

  it('niega la pantalla cuando el endpoint de capacidades no existe (404)', async () => {
    // 404: el contrato de capacidades no está publicado. En modo estricto no se
    // puede confirmar el plan, así que no habilita la vista ni el menú.
    state.capabilities = { status: 404, data: { code: 'NOT_FOUND' } };

    renderAt('/panel/eventos');

    expect(
      await screen.findByRole('heading', {
        name: 'No pudimos verificar el plan de esta sede',
      }),
    ).toBeTruthy();
    expect(screen.queryByText('pantalla de eventos')).toBeNull();
    expect(screen.queryByRole('link', { name: /^Eventos$/ })).toBeNull();
  });

  it('no monta la vista con capacidad cuando el plan no se pudo verificar (500)', async () => {
    // 500: no hay decisión de plan verificable. La capacidad queda sin acreditar,
    // así que la vista no se monta ni el menú ofrece el enlace; el aviso es
    // recuperable (la API sigue siendo la autoridad).
    state.capabilities = {
      status: 500,
      data: { code: 'INTERNAL', message: 'No disponible' },
    };

    renderAt('/panel/eventos');

    // `shouldRetry` reintenta una vez los 5xx: el aviso aparece tras ese intento.
    expect(
      await screen.findByRole(
        'heading',
        { name: 'No pudimos verificar el plan de esta sede' },
        { timeout: 5000 },
      ),
    ).toBeTruthy();
    expect(screen.queryByText('pantalla de eventos')).toBeNull();
    expect(screen.queryByRole('link', { name: /^Eventos$/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Noticias$/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });

  it('recupera la vista cuando el reintento sí verifica el plan', async () => {
    state.capabilities = { status: 500, data: { code: 'INTERNAL' } };

    renderAt('/panel/eventos');

    const retry = await screen.findByRole(
      'button',
      { name: 'Reintentar' },
      { timeout: 5000 },
    );
    state.capabilities = {
      status: 200,
      data: capabilitiesWith('eventos.gestionar', 'noticias.crear'),
    };
    fireEvent.click(retry);

    expect(await screen.findByText('pantalla de eventos')).toBeTruthy();
  });

  it('no rompe una ruta sin requisito de capacidad cuando el plan falla (500)', async () => {
    state.capabilities = { status: 500, data: { code: 'INTERNAL' } };
    state.permissions = {};

    renderAt('/panel/contrasenas');

    expect(await screen.findByText('pantalla de contraseñas')).toBeTruthy();
  });

  it.each([
    ['404', 404],
    ['500', 500],
  ])(
    'un Maestro conserva Noticias con el plan sin verificar (%s)',
    async (_label, status) => {
      // El permiso de plataforma no depende del plan de una sede: publicar una
      // noticia general debe seguir disponible aunque /capabilities no exista o
      // falle de forma transitoria.
      state.master = true;
      state.venues = [venue];
      state.permissions = {
        'establishment:read': 'platform',
        'news:create': 'platform',
      };
      state.capabilities = { status, data: { code: 'NO_PLAN' } };

      renderAt('/panel/noticias');

      expect(
        await screen.findByText('pantalla de noticias', {}, { timeout: 5000 }),
      ).toBeTruthy();
      expect(screen.getByRole('link', { name: /^Noticias$/ })).toBeTruthy();
    },
  );
});

describe('rutas de sesión', () => {
  it('manda al login sin sesión y guarda el destino del panel', async () => {
    state.auth = 'anonymous';

    renderAt('/panel/eventos');

    expect(await screen.findByText('pantalla de login')).toBeTruthy();
    expect(screen.queryByText('pantalla de eventos')).toBeNull();
  });

  it('monta /cuenta con sesión aunque la cuenta no administre sedes', async () => {
    state.venues = [];
    state.permissions = {};

    renderAt('/cuenta');

    expect(await screen.findByText('perfil personal')).toBeTruthy();
  });

  it('manda al login desde /cuenta sin sesión', async () => {
    state.auth = 'anonymous';

    renderAt('/cuenta/reservas');

    expect(await screen.findByText('pantalla de login')).toBeTruthy();
  });

  it('monta /panel/contrasenas solo con sesión, sin clave ni capacidad de sede', async () => {
    state.permissions = {};

    renderAt('/panel/contrasenas');

    expect(await screen.findByText('pantalla de contraseñas')).toBeTruthy();
  });

  it('monta /panel/admin/planes solo con sesión, sin clave ni capacidad de sede', async () => {
    state.permissions = {};

    renderAt('/panel/admin/planes');

    expect(await screen.findByText('pantalla de planes del maestro')).toBeTruthy();
  });

  it('una ruta desconocida del panel muestra el 404 dentro del layout', async () => {
    renderAt('/panel/seccion-inexistente');

    expect(
      await screen.findByRole('heading', { name: 'Esta página no existe' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('navigation', { name: 'Panel del propietario' }),
    ).toBeTruthy();
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute('content'),
    ).toBe('noindex,follow');
    expect(screen.queryByText('pantalla de eventos')).toBeNull();
  });

  it('manda al login si la ruta desconocida del panel es anónima', async () => {
    state.auth = 'anonymous';

    renderAt('/panel/seccion-inexistente');

    expect(await screen.findByText('pantalla de login')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Esta página no existe' })).toBeNull();
  });
});
