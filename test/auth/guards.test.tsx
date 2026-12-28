/** @vitest-environment jsdom */
import { sampleData, makePermissions, makeUnauthenticatedError, makeInternalError } from './mocks/guards.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const auth = vi.hoisted(() => ({ status: 'authenticated' as 'authenticated' | 'anonymous' | 'loading' }));
const perms = vi.hoisted(() => ({
  current: {
    isLoading: false,
    error: null as unknown,
    membershipStatus: 'active' as string | null,
    permissions: {} as Record<string, string>,
    requirePermission: ((_code: string, _options?: { scope?: string }) =>
      true) as (code: string, options?: { scope?: string }) => boolean,
    refetch: vi.fn(),
  },
}));
const owner = vi.hoisted(() => ({
  pendingEstablishments: false,
  establishmentsError: false,
  establishmentsStatus: null as number | null,
  canManage: true,
}));
const master = vi.hoisted(() => ({ isMaster: false, checking: false }));
const preview = vi.hoisted(() => ({ open: false }));
const caps = vi.hoisted(() => ({
  allowed: true,
  known: true,
  error: null as unknown,
  refetch: vi.fn(),
}));

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ status: auth.status }) }));
vi.mock('../../src/auth/usePermissions', () => ({ usePermissions: () => perms.current }));
vi.mock('../../src/auth/useCapabilities', () => ({
  useCapabilities: () => ({
    context: caps.known
      ? {
          establishmentId: initialStateData.establishmentId,
          plan: { id: initialStateData.id2, name: initialStateData.name2 },
          permissions: {},
          capabilities: caps.allowed ? ['noticias.crear'] : [],
        }
      : null,
    hasCapability: () => caps.allowed,
    isLoading: false,
    error: caps.error,
    refetch: caps.refetch,
  }),
}));
vi.mock('../../src/auth/guardMode', () => ({ authzGuardEnabled: true }));
vi.mock('../../src/auth/routePreview', () => ({ routesPreviewOpen: () => preview.open }));
vi.mock('../../src/dashboard/useOwnerCourts', () => ({ useOwnerCourts: () => owner }));
vi.mock('../../src/dashboard/useMasterAccess', () => ({ useMasterAccess: () => master }));

import { ApiError } from '../../src/api/client';
import { OwnerRoute } from '../../src/auth/OwnerRoute';
import { ProtectedRoute, PermissionRoute } from '../../src/auth/ProtectedRoute';

afterEach(cleanup);

function LoginProbe() {
  const location = useLocation();
  return <p>login desde {(location.state as { from?: string } | null)?.from}</p>;
}

function renderGuard(element: ReactNode, path = '/panel/est-1/reportes') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginProbe />} />
        <Route element={element}>
          <Route path="/panel/:establishmentId/reportes" element={<p>contenido permitido</p>} />
          <Route path="/panel" element={<p>inicio del panel</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  auth.status = 'authenticated';
  perms.current = {
    isLoading: false,
    error: null,
    membershipStatus: sampleData.membershipStatus,
    permissions: {},
    requirePermission: () => true,
    refetch: vi.fn(),
  };
  owner.pendingEstablishments = false;
  owner.establishmentsError = false;
  owner.establishmentsStatus = null;
  owner.canManage = true;
  master.isMaster = false;
  master.checking = false;
  preview.open = false;
  caps.allowed = true;
  caps.error = null;
  caps.refetch.mockReset();
});

describe('ProtectedRoute', () => {
  it('espera la sesión y deja pasar al autenticado', () => {
    auth.status = 'loading';
    renderGuard(<ProtectedRoute />);
    expect(screen.getByText('Cargando tu sesión…')).toBeTruthy();

    cleanup();
    auth.status = 'authenticated';
    renderGuard(<ProtectedRoute />);
    expect(screen.getByText('contenido permitido')).toBeTruthy();
  });

  it('sin sesión redirige al login guardando el destino', () => {
    auth.status = 'anonymous';
    renderGuard(<ProtectedRoute />);

    expect(screen.getByText('login desde /panel/est-1/reportes')).toBeTruthy();
  });
});

describe('PermissionRoute', () => {
  it('deja pasar cuando la clave está concedida', () => {
    perms.current.requirePermission = (code, options) => {
      expect(code).toBe('report:read');
      expect(options?.scope).toBe('tenant');
      return true;
    };

    renderGuard(<PermissionRoute permission="report:read" />);

    expect(screen.getByText('contenido permitido')).toBeTruthy();
  });

  it('niega con la pantalla de acceso cuando falta la clave', () => {
    perms.current.requirePermission = () => false;

    renderGuard(<PermissionRoute permission="report:read" />);

    expect(screen.getByRole('heading', { name: 'No tienes permiso para esta pantalla' })).toBeTruthy();
    expect(screen.queryByText('report:read')).toBeNull();
    expect(screen.getByText(/tu rol no tiene el permiso necesario/i)).toBeTruthy();
    expect(screen.queryByText('contenido permitido')).toBeNull();
  });

  it('bloquea una membresía invitada aunque tenga la clave', () => {
    perms.current.membershipStatus = 'invited';

    renderGuard(<PermissionRoute permission="report:read" />);

    expect(screen.getByRole('heading', { name: 'Tu invitación está pendiente' })).toBeTruthy();
  });

  it('deja pasar a un permiso de plataforma con membresía suspendida', () => {
    perms.current.membershipStatus = 'suspended';
    perms.current.permissions = makePermissions();

    renderGuard(<PermissionRoute permission="report:read" />);

    expect(screen.getByText('contenido permitido')).toBeTruthy();
  });

  it('muestra el cargador de permisos y redirige cuando un 401 termina la sesión', () => {
    perms.current.isLoading = true;
    renderGuard(<PermissionRoute permission="report:read" />);
    expect(screen.getByText('Comprobando tu acceso…')).toBeTruthy();

    cleanup();
    perms.current.isLoading = false;
    perms.current.error = new ApiError(401, makeUnauthenticatedError());
    auth.status = 'anonymous';
    renderGuard(<PermissionRoute permission="report:read" />);
    expect(screen.getByText('login desde /panel/est-1/reportes')).toBeTruthy();
  });

  it('muestra el error de permisos y permite reintentar', () => {
    perms.current.error = new ApiError(500, makeInternalError());

    renderGuard(<PermissionRoute permission="report:read" />);

    expect(screen.getByRole('alert').textContent).toBe('No pudimos validar tu acceso');
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    screen.getByRole('button', { name: 'Reintentar' }).click();
    expect(perms.current.refetch).toHaveBeenCalledTimes(1);
  });

  it('niega sin montar cuando falta la capacidad de plan', () => {
    caps.allowed = false;

    renderGuard(
      <PermissionRoute permission="establishment:read" capability="noticias.crear">
        <p>contenido permitido</p>
      </PermissionRoute>,
    );

    expect(
      screen.getByRole('heading', { name: 'Tu plan no incluye esta función' }),
    ).toBeTruthy();
    expect(screen.getByText('Noticias de la sede')).toBeTruthy();
    expect(screen.queryByText('noticias.crear')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Ver planes y mejorar' }).getAttribute('href'),
    ).toBe('/panel/planes');
    expect(screen.queryByText('contenido permitido')).toBeNull();
  });

  it('monta la pantalla con permiso y capacidad', () => {
    renderGuard(
      <PermissionRoute permission="establishment:read" capability="noticias.crear">
        <p>contenido permitido</p>
      </PermissionRoute>,
    );

    expect(screen.getByText('contenido permitido')).toBeTruthy();
  });

  it('con vista previa activa deja pasar', () => {
    preview.open = true;
    auth.status = 'anonymous';

    renderGuard(<PermissionRoute permission="report:read" />);

    expect(screen.getByText('contenido permitido')).toBeTruthy();
  });
});

describe('OwnerRoute', () => {
  it('espera las sedes y deja pasar al dueño', () => {
    owner.pendingEstablishments = true;
    renderGuard(<OwnerRoute />);
    expect(screen.getByText('Cargando tus sedes…')).toBeTruthy();

    cleanup();
    owner.pendingEstablishments = false;
    renderGuard(<OwnerRoute />);
    expect(screen.getByText('contenido permitido')).toBeTruthy();
  });

  it('redirige al login cuando la sesión expiró', () => {
    owner.establishmentsStatus = 401;
    renderGuard(<OwnerRoute />);

    expect(screen.getByText('login desde /panel/est-1/reportes')).toBeTruthy();
  });

  it('explica cuando no hay sedes o falló la carga', () => {
    owner.canManage = false;
    renderGuard(<OwnerRoute />);
    expect(screen.getByRole('heading', { name: 'No tienes sedes' })).toBeTruthy();

    cleanup();
    owner.establishmentsError = true;
    renderGuard(<OwnerRoute />);
    expect(screen.getByRole('heading', { name: 'No pudimos cargar tus sedes' })).toBeTruthy();
  });

  it('deja pasar al administrador maestro sin sedes', () => {
    owner.canManage = false;
    master.isMaster = true;

    renderGuard(<OwnerRoute />);

    expect(screen.getByText('contenido permitido')).toBeTruthy();
  });
});
