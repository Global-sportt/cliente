/** @vitest-environment jsdom */
import { sampleData, mockNormalizeDayKey, mockNormalizeDayKey2, mockNormalizeDayKey3 } from './mocks/DayCloseNoticeRoute.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { DayCloseNoticeRoute, normalizeDayKey } from '../../src/dashboard/DayCloseNoticeRoute';
import { PermissionRoute } from '../../src/auth/ProtectedRoute';
import { selectEstablishment, useActiveEstablishmentId } from '../../src/dashboard/activeVenue';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const auth = vi.hoisted(() => ({
  status: 'authenticated' as string,
  permission: 'shift:read' as string,
  allowed: true,
}));

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: auth.status }),
}));

vi.mock('../../src/auth/guardMode', () => ({ authzGuardEnabled: true }));

// El guard se prueba encendido: la vista previa sin sesión de `npm run dev`
// desactivaría justo la comprobación que este caso mide.
vi.mock('../../src/auth/routePreview', () => ({ routesPreviewOpen: () => false }));

vi.mock('../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    isLoading: false,
    error: null,
    membershipStatus: initialStateData.membershipStatus,
    requirePermission: (code: string) => auth.allowed && code === auth.permission,
    refetch: () => {},
  }),
}));

vi.mock('../../src/auth/useCapabilities', () => ({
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
  selectEstablishment(sampleData.emptyText);
});

describe('aviso de cierre de día', () => {
  it('lleva al histórico de operación con la fecha pedida', async () => {
    renderNotice(sampleData.renderNoticeInput);

    await waitFor(() =>
      expect(screen.getByTestId('detail')).toBeTruthy(),
    );
    expect(screen.getByTestId('detail').textContent).toContain(
      '/panel/operacion?fecha=2026-12-12',
    );
    expect(screen.getByTestId('active-venue').textContent).toBe('est-1');
  });

  it('sin fecha válida desvía al detalle sin inventar un día', async () => {
    renderNotice(sampleData.renderNoticeInput2);

    await waitFor(() => expect(screen.getByTestId('detail')).toBeTruthy());
    expect(screen.getByTestId('detail-search').textContent).toBe('');
    expect(screen.getByTestId('detail').textContent).toContain('/panel/operacion');
  });

  it('con otra sede no desvía ni pinta el detalle', async () => {
    auth.allowed = false;

    renderNotice(sampleData.renderNoticeInput3);

    await waitFor(() =>
      expect(screen.queryByTestId('detail')).toBeNull(),
    );
    expect(screen.getByTestId('active-venue').textContent).toBe('ninguna');
    expect(screen.getByText(/no tienes acceso|acceso/i)).toBeTruthy();
  });

  it('solo acepta fechas reales en el formato del enlace', () => {
    expect(normalizeDayKey(mockNormalizeDayKey)).toBe('2026-12-12');
    expect(normalizeDayKey(mockNormalizeDayKey2)).toBeNull();
    expect(normalizeDayKey(mockNormalizeDayKey3)).toBeNull();
    expect(normalizeDayKey(undefined)).toBeNull();
  });
});
