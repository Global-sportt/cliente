/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { Outlet } from 'react-router-dom';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Recaudo quedó fuera de la navegación principal del panel, pero sigue siendo
 * una ruta dedicada de la sede. Este test fija el cableado de `App`: el path
 * `/panel/:establishmentId/recaudo` renderiza Recaudo y pasa por el permiso
 * `report:read` de la sede.
 */

const guards = vi.hoisted(() => ({
  permissions: [] as Array<{ permission?: string; scope?: string }>,
}));

vi.mock('./auth/ProtectedRoute', () => ({
  ProtectedRoute: () => <Outlet />,
  PermissionRoute: (props: { permission?: string; scope?: string }) => {
    guards.permissions.push({ permission: props.permission, scope: props.scope });
    return <Outlet />;
  },
}));
vi.mock('./auth/OwnerRoute', () => ({ OwnerRoute: () => <Outlet /> }));
vi.mock('./dashboard/useOwnerCourts', () => ({
  useOwnerCourts: () => ({ venues: [] }),
}));
vi.mock('./components/dashboard/DashboardLayout', () => ({
  DashboardLayout: () => <Outlet />,
}));
vi.mock('./pages/CollectionsPage', () => ({
  CollectionsPage: () => <p>recaudo de la sede</p>,
}));
vi.mock('./pages/dashboard/DashboardPage', () => ({
  DashboardPage: () => <p>inicio del panel</p>,
}));

import App from './App';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('ruta de Recaudo', () => {
  beforeEach(() => {
    guards.permissions = [];
  });
  afterEach(cleanup);

  it('sigue montada como ruta dedicada de la sede', () => {
    renderAt('/panel/est-1/recaudo');

    expect(screen.getByText('recaudo de la sede')).toBeTruthy();
  });

  it('exige report:read en la sede, no solo la sesión', () => {
    renderAt('/panel/est-1/recaudo');

    expect(guards.permissions).toContainEqual({
      permission: 'report:read',
      scope: 'tenant',
    });
  });

  it('no se monta en el panel del dueño', () => {
    renderAt('/panel');

    expect(screen.queryByText('recaudo de la sede')).toBeNull();
  });
});
