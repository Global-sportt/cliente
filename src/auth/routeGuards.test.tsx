/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./AuthProvider', () => ({ useAuth: () => ({ status: 'anonymous' }) }));
vi.mock('./routePreview', () => ({ routesPreviewOpen: () => true }));
vi.mock('./guardMode', () => ({ authzGuardEnabled: () => true }));
vi.mock('./usePermissions', () => ({ usePermissions: () => ({}) }));
vi.mock('../dashboard/useOwnerCourts', () => ({ useOwnerCourts: () => ({}) }));
vi.mock('../dashboard/useMasterAccess', () => ({ useMasterAccess: () => ({}) }));

import { OwnerRoute } from './OwnerRoute';
import { ProtectedRoute } from './ProtectedRoute';

describe('guards en vista previa', () => {
  it('ProtectedRoute deja pasar sin sesión cuando la vista previa está activa', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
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
      <MemoryRouter initialEntries={['/']}>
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
