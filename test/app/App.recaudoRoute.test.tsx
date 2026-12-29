/** @vitest-environment jsdom */
import { mockRenderAt, mockRenderAt2 } from './mocks/App.recaudoRoute.mock';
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

vi.mock('../../src/auth/ProtectedRoute', () => ({
  ProtectedRoute: () => <Outlet />,
  PermissionRoute: (props: { permission?: string; scope?: string }) => {
    guards.permissions.push({ permission: props.permission, scope: props.scope });
    return <Outlet />;
  },
}));
vi.mock('../../src/auth/OwnerRoute', () => ({ OwnerRoute: () => <Outlet /> }));
vi.mock('../../src/dashboard/useOwnerCourts', () => ({
  useOwnerCourts: () => ({ venues: [] }),
}));
vi.mock('../../src/components/dashboard/DashboardLayout', () => ({
  DashboardLayout: () => <Outlet />,
}));
vi.mock('../../src/pages/CollectionsPage', () => ({
  CollectionsPage: () => <p>recaudo de la sede</p>,
}));
vi.mock('../../src/pages/dashboard/DashboardPage', () => ({
  DashboardPage: () => <p>inicio del panel</p>,
}));

import App from '../../src/App';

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
    renderAt(mockRenderAt);

    expect(screen.getByText('recaudo de la sede')).toBeTruthy();
  });

  it('exige report:read en la sede, no solo la sesión', () => {
    renderAt(mockRenderAt);

    expect(guards.permissions).toContainEqual({
      permission: 'report:read',
      scope: 'tenant',
    });
  });

  it('no se monta en el panel del dueño', () => {
    renderAt(mockRenderAt2);

    expect(screen.queryByText('recaudo de la sede')).toBeNull();
  });
});
