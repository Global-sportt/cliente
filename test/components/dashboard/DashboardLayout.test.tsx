/** @vitest-environment jsdom */
import {
  sampleData,
  makeUser,
  makeSet,
  makeSet2,
  makeSet3,
  makeSet4,
  makeSet5,
  makeSet6,
} from './mocks/DashboardLayout.mock';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { makeOwnerUser, makeOwnerVenues } = await vi.hoisted(() => import('../../auth/mocks/users.mock'));

const auth = vi.hoisted(() => ({
  user: makeOwnerUser(),
  logout: vi.fn(),
}));
const owner = vi.hoisted(() => ({
  owner: true,
  staff: false,
  venues: makeOwnerVenues(),
}));
const master = vi.hoisted(() => ({ isMaster: false }));
const perms = vi.hoisted(() => ({
  allowed: new Set<string>(),
  platform: new Set<string>(),
  calls: [] as Array<{ code: string; scope?: string }>,
}));
const caps = vi.hoisted(() => ({ allowed: new Set<string>() }));

vi.mock('../../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ user: auth.user, logout: auth.logout }),
}));
vi.mock('../../../src/dashboard/useMasterAccess', () => ({ useMasterAccess: () => master }));
vi.mock('../../../src/dashboard/useOwnerCourts', () => ({ useOwnerCourts: () => owner }));
vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string, options?: { scope?: string }) => {
      perms.calls.push({ code, scope: options?.scope });
      // `platform` solo lo concede el mapa de plataforma; el resto lo concede
      // el conjunto de claves de sede.
      return options?.scope === 'platform'
        ? perms.platform.has(code)
        : perms.allowed.has(code);
    },
  }),
}));
vi.mock('../../../src/auth/useCapabilities', () => ({
  useCapabilities: () => ({
    hasCapability: (code: string) => caps.allowed.has(code),
    isLoading: false,
  }),
}));
vi.mock('../../../src/auth/routePreview', () => ({ routesPreviewOpen: () => false }));
vi.mock('../../../src/components/dashboard/ExpiredPlanBanner', () => ({ ExpiredPlanBanner: () => null }));

import { DashboardLayout } from '../../../src/components/dashboard/DashboardLayout';

afterEach(cleanup);

function setViewport(matches: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function renderLayout(path = '/panel') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/panel" element={<DashboardLayout />}>
          <Route index element={<p>contenido del panel</p>} />
          <Route path="turnos" element={<p>vista de turnos</p>} />
        </Route>
        <Route path="/login" element={<p>página de login</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('DashboardLayout', () => {
  beforeEach(() => {
    auth.logout.mockReset();
    auth.logout.mockResolvedValue(undefined);
    auth.user = makeUser();
    owner.owner = true;
    owner.staff = false;
    master.isMaster = false;
    perms.allowed = new Set(makeSet());
    perms.calls = [];
    perms.platform = new Set();
    caps.allowed = new Set(makeSet2());
    setViewport(false);
  });

  it('mantiene Configuración en el menú sin duplicar el acceso al equipo', () => {
    perms.allowed.add('membership:read');
    renderLayout();
    expect(screen.getByRole('link', { name: 'Configuración' }).getAttribute('href'))
      .toBe('/panel/configuracion');
    expect(screen.queryByRole('link', { name: /Equipo|Administrar usuarios/ })).toBeNull();
  });

  it('ofrece acceso directo al equipo si el dueño no puede editar la sede', () => {
    perms.allowed.delete('establishment:update');
    perms.allowed.add('membership:read');
    renderLayout();
    expect(screen.queryByRole('link', { name: 'Configuración' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Administrar usuarios' }).getAttribute('href'))
      .toBe('/panel/equipo');
  });

  it('no ofrece el acceso alternativo sin permiso de lectura del equipo', () => {
    perms.allowed.delete('establishment:update');
    renderLayout();
    expect(screen.queryByRole('link', { name: 'Administrar usuarios' })).toBeNull();
  });

  it('oculta Turnos sin permiso de lectura de turnos aunque pueda leer reportes', () => {
    renderLayout();
    expect(screen.queryByRole('button', { name: 'Turnos' })).toBeNull();
  });

  it('abre el historial desde Turnos y permite volver a plegar el menú', () => {
    perms.allowed = new Set(makeSet3());
    renderLayout();
    const toggle = screen.getByRole('button', { name: 'Turnos' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(screen.getByRole('link', { name: 'Operación del día' }).getAttribute('href')).toBe('/panel/operacion');
    fireEvent.click(screen.getByRole('link', { name: 'Historial' }));
    expect(screen.getByText('vista de turnos')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Reportes de turnos' })).toBeNull();
    fireEvent.click(toggle);
    expect(screen.queryByRole('link', { name: 'Historial' })).toBeNull();
  });

  it('expande Turnos al abrir el historial por enlace directo', () => {
    perms.allowed.add('shift:read');
    renderLayout(sampleData.panelTurnosRoute);
    expect(screen.getByRole('button', { name: 'Turnos' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'Historial' }).getAttribute('aria-current')).toBe('page');
  });

  it('no expone Recaudo en la navegación principal', () => {
    renderLayout();

    expect(screen.queryByRole('link', { name: /Recaudo/ })).toBeNull();
    // `report:read` sigue gobernando Reportes, pero no se pide por una entrada
    // de Recaudo que ya no existe en el menú.
    expect(screen.getByRole('link', { name: /Reportes/ })).toBeTruthy();
  });

  it('filtra cada entrada del menú por su clave de permiso', () => {
    perms.allowed = new Set(makeSet4());
    renderLayout();

    expect(screen.getByRole('link', { name: /Dashboard/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Reservas/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Reportes/ })).toBeNull();
  });

  it('oculta Noticias sin la capacidad noticias.crear', () => {
    caps.allowed = new Set();
    renderLayout();

    expect(screen.queryByRole('link', { name: /^Noticias$/ })).toBeNull();
    expect(
      screen.getAllByRole('link', { name: /Notificaciones/ }).length,
    ).toBeGreaterThan(0);
  });

  it('muestra Noticias al Maestro con news:create de plataforma aunque el plan no la acredite', () => {
    perms.allowed = new Set(makeSet4());
    perms.platform = new Set(makeSet5());
    caps.allowed = new Set();
    renderLayout();

    expect(screen.getByRole('link', { name: /^Noticias$/ })).toBeTruthy();
    // Eventos no tiene permiso de plataforma que lo sustituya.
    expect(screen.queryByRole('link', { name: /^Eventos$/ })).toBeNull();
  });

  it('oculta Eventos sin la capacidad eventos.gestionar de la sede', () => {
    caps.allowed = new Set(makeSet6());
    renderLayout();

    expect(screen.queryByRole('link', { name: /^Eventos$/ })).toBeNull();
  });

  it('muestra Eventos con permiso y capacidad de la sede', () => {
    renderLayout();

    expect(screen.getByRole('link', { name: /^Eventos$/ })).toBeTruthy();
  });

  it('lleva Mi cuenta al perfil autenticado', () => {
    renderLayout();

    fireEvent.click(screen.getByRole('button', { name: /Ana Pérez/ }));

    expect(screen.getByRole('menuitem', { name: 'Mi cuenta' }).getAttribute('href')).toBe(
      '/cuenta',
    );
  });

  it('pinta la navegación, el usuario y el contenido de la ruta', () => {
    renderLayout();

    expect(screen.getByText('contenido del panel')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Bienvenido, Ana Pérez' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Panel del propietario' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Reservas/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Calendario/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ana Pérez/ })).toBeTruthy();
    expect(screen.getByText('AP')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Contraseñas/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Mis establecimientos$/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Planes$/ })).toBeNull();
  });

  it('abre el menú de usuario y lo cierra al hacer clic fuera', () => {
    renderLayout();

    fireEvent.click(screen.getByRole('button', { name: /Ana Pérez/ }));
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Configuración' })).toBeTruthy();

    fireEvent.mouseDown(document.body);

    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('muestra Contraseñas solo para el administrador maestro', () => {
    master.isMaster = true;
    renderLayout();

    expect(screen.getByRole('link', { name: /Contraseñas/ })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /^Mis establecimientos$/ }).getAttribute('href'),
    ).toBe('/panel/admin/establecimientos');
    expect(screen.getByRole('link', { name: /^Planes$/ }).getAttribute('href')).toBe(
      '/panel/admin/planes',
    );
    expect(screen.getByRole('link', { name: /^Marketing$/ }).getAttribute('href')).toBe(
      '/panel/admin/marketing',
    );
  });

  it('saluda al equipo con el nombre del usuario', () => {
    owner.owner = false;
    owner.staff = true;
    renderLayout();

    expect(screen.getByRole('heading', { name: 'Bienvenido, Ana Pérez' })).toBeTruthy();
  });

  it('cierra la sesión y navega al login', async () => {
    renderLayout();

    fireEvent.click(screen.getByRole('button', { name: /Cerrar sesión/ }));

    await waitFor(() => expect(auth.logout).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('página de login')).toBeTruthy();
  });

  it('en móvil abre y cierra el menú lateral', () => {
    setViewport(true);
    renderLayout();

    const toggle = screen.getByRole('button', { name: 'Abrir menú' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle);

    expect(screen.getByRole('button', { name: 'Cerrar menú' })).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }));

    expect(screen.queryByRole('button', { name: 'Cerrar menú' })).toBeNull();
  });
});
