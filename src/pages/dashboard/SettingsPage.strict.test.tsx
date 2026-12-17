/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPermissionsCache } from '../../api/permissionsCache';
import { installTransport, type TransportReply } from '../../api/testTransport';
import { PermissionRoute } from '../../auth/ProtectedRoute';
import { PANEL_ACCESS } from '../../auth/panelAccess';
import { selectEstablishment, useActiveEstablishmentId } from '../../dashboard/activeVenue';
import { SettingsPage } from './SettingsPage';

vi.mock('../../auth/guardMode', () => ({ authzGuardEnabled: true }));
vi.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'authenticated', user: { displayName: 'Ana' } }),
}));
vi.mock('../../dashboard/useOwnerCourts', () => ({
  useOwnerCourts: () => ({
    venues: [
      { id: 'est-1', name: 'Sede Norte', groups: ['owner'] },
      { id: 'est-2', name: 'Sede Sur', groups: ['owner'] },
    ],
  }),
}));

function GuardedSettings() {
  const id = useActiveEstablishmentId();
  return (
    <PermissionRoute establishmentId={id} permission={PANEL_ACCESS['/panel/configuracion'].permission}>
      <SettingsPage />
    </PermissionRoute>
  );
}

let transport: ReturnType<typeof installTransport>;
const teamLink = { name: 'Administrar usuarios' };

function renderSettings(failure?: TransportReply) {
  transport.setHandler(({ url, params }) => {
    if (url === '/auth/me/permissions') {
      const id = params.establishmentId;
      if (failure && id === 'est-2') return failure;
      return {
        status: 200,
        data: {
          version: 'v1', establishmentId: id, role: 'owner', membershipStatus: 'active',
          permissions: {
            'establishment:update': 'establishment',
            'membership:read': id === 'est-2' ? 'establishment' : 'own',
          },
        },
      };
    }
    if (url?.startsWith('/establishments/')) return { status: 200, data: null };
    throw new Error('Solicitud inesperada a ' + url);
  });
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, gcTime: Infinity } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter><GuardedSettings /></MemoryRouter>
    </QueryClientProvider>,
  );
  return () => { failure = undefined; };
}

describe('Configuración con permisos de la sede activa', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_ROUTES_UNPROTECTED', '0');
    selectEstablishment('est-1');
    transport = installTransport();
  });

  afterEach(() => {
    cleanup();
    transport.restore();
    clearPermissionsCache();
    vi.unstubAllEnvs();
  });

  it('consulta la nueva sede y exige permiso de lectura con alcance de sede', async () => {
    renderSettings();
    await screen.findByDisplayValue('Sede Norte');
    expect(screen.queryByRole('link', teamLink)).toBeNull();
    act(() => selectEstablishment('est-2'));
    expect((await screen.findByRole('link', teamLink)).getAttribute('href')).toBe('/panel/equipo');
    expect(screen.getByDisplayValue('Sede Sur')).toBeTruthy();
    const ids = transport.requests.filter(r => r.url === '/auth/me/permissions')
      .map(r => r.params.establishmentId);
    expect([...new Set(ids)]).toEqual(['est-1', 'est-2']);
  });

  it.each([
    { status: 403, message: 'Sin acceso a la sede.' },
    { status: 503, message: 'Servicio no disponible.' },
  ])('bloquea el acceso tras un $status y permite reintentar', async ({ status, message }) => {
    selectEstablishment('est-2');
    const failure = { status, data: { code: 'PERMISSIONS_ERROR', message } };
    const recover = renderSettings(failure);
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(screen.queryByRole('link', teamLink)).toBeNull();
    recover();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('link', teamLink)).toBeTruthy();
  });
});
