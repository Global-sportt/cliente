/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { DayCloseNoticeRoute, normalizeDayKey } from './DayCloseNoticeRoute';
import { PermissionRoute } from '../auth/ProtectedRoute';
import { selectEstablishment, useActiveEstablishmentId } from './activeVenue';

const auth = vi.hoisted(() => ({
  status: 'authenticated' as string,
  permission: 'shift:read' as string,
  allowed: true,
}));

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ status: auth.status }),
}));

vi.mock('../auth/guardMode', () => ({ authzGuardEnabled: true }));

// El guard se prueba encendido: la vista previa sin sesión de `npm run dev`
// desactivaría justo la comprobación que este caso mide.
vi.mock('../auth/routePreview', () => ({ routesPreviewOpen: () => false }));

vi.mock('../auth/usePermissions', () => ({
  usePermissions: () => ({
    isLoading: false,
    error: null,
    membershipStatus: 'active',
    requirePermission: (code: string) => auth.allowed && code === auth.permission,
    refetch: () => {},
  }),
}));

vi.mock('../auth/useCapabilities', () => ({
  useCapabilities: () => ({
    context: null,
    snapshot: null,
    capabilities: [],
    hasCapability: () => true,
    requireCapability: () => true,
    isLoading: false,
    error: null,
    refetch: () => {},
  }),
}));

function ActiveVenueProbe() {
  const activeId = useActiveEstablishmentId();
  return <p data-testid="active-venue">{activeId || 'ninguna'}</p>;
}

function DetailPage() {
  const location = useLocation();
  return (
    <p data-testid="detail">
      {location.pathname}
      {location.search}
      <span data-testid="detail-search">{location.search}</span>
    </p>
  );
}

function renderNotice(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ActiveVenueProbe />
      <Routes>
        <Route element={<PermissionRoute permission="shift:read" scope="tenant" />}>
          <Route
            path="/establecimientos/:establishmentId/cierres/:fecha"
            element={<DayCloseNoticeRoute />}
          />
        </Route>
        <Route path="/panel/operacion" element={<DetailPage />} />
        <Route path="/login" element={<p data-testid="login">login</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  auth.status = 'authenticated';
  auth.permission = 'shift:read';
  auth.allowed = true;
});

afterEach(() => {
  cleanup();
  selectEstablishment('');
});

describe('aviso de cierre de día', () => {
  it('lleva al histórico de operación con la fecha pedida', async () => {
    renderNotice('/establecimientos/est-1/cierres/2026-12-12');

    await waitFor(() =>
      expect(screen.getByTestId('detail')).toBeTruthy(),
    );
    expect(screen.getByTestId('detail').textContent).toContain(
      '/panel/operacion?fecha=2026-12-12',
    );
    expect(screen.getByTestId('active-venue').textContent).toBe('est-1');
  });

  it('sin fecha válida desvía al detalle sin inventar un día', async () => {
    renderNotice('/establecimientos/est-1/cierres/2026-02-31');

    await waitFor(() => expect(screen.getByTestId('detail')).toBeTruthy());
    expect(screen.getByTestId('detail-search').textContent).toBe('');
    expect(screen.getByTestId('detail').textContent).toContain('/panel/operacion');
  });

  it('con otra sede no desvía ni pinta el detalle', async () => {
    auth.allowed = false;

    renderNotice('/establecimientos/est-2/cierres/2026-12-12');

    await waitFor(() =>
      expect(screen.queryByTestId('detail')).toBeNull(),
    );
    expect(screen.getByTestId('active-venue').textContent).toBe('ninguna');
    expect(screen.getByText(/no tienes acceso|acceso/i)).toBeTruthy();
  });

  it('solo acepta fechas reales en el formato del enlace', () => {
    expect(normalizeDayKey('2026-12-12')).toBe('2026-12-12');
    expect(normalizeDayKey('2026-12-32')).toBeNull();
    expect(normalizeDayKey('12-12-2026')).toBeNull();
    expect(normalizeDayKey(undefined)).toBeNull();
  });
});
