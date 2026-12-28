/** @vitest-environment jsdom */
import { makeCases } from './mocks/routeGuards.mock';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ status: initialStateData.status2 }) }));
vi.mock('../../src/auth/routePreview', () => ({ routesPreviewOpen: () => true }));
vi.mock('../../src/auth/guardMode', () => ({ authzGuardEnabled: () => true }));
vi.mock('../../src/auth/usePermissions', () => ({ usePermissions: () => ({}) }));
vi.mock('../../src/dashboard/useOwnerCourts', () => ({ useOwnerCourts: () => ({}) }));
vi.mock('../../src/dashboard/useMasterAccess', () => ({ useMasterAccess: () => ({}) }));

import { OwnerRoute } from '../../src/auth/OwnerRoute';
import { ProtectedRoute } from '../../src/auth/ProtectedRoute';

describe('guards en vista previa', () => {
  it('ProtectedRoute deja pasar sin sesión cuando la vista previa está activa', () => {
    render(
      <MemoryRouter initialEntries={makeCases()}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<p>panel protegido</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('panel protegido')).toBeTruthy();
  });

  it('OwnerRoute deja pasar sin sedes cuando la vista previa está activa', () => {
    render(
      <MemoryRouter initialEntries={makeCases()}>
        <Routes>
          <Route element={<OwnerRoute />}>
            <Route path="/" element={<p>panel del dueño</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('panel del dueño')).toBeTruthy();
  });
});
