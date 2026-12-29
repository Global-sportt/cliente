/** @vitest-environment jsdom */
import {
  sampleData,
  teamLink,
  makeHttp200Null,
  mockSelectEstablishment,
  mockSelectEstablishment2,
  makeCases,
  mockCode,
} from './mocks/SettingsPage.strict.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPermissionsCache } from '../../../src/api/permissionsCache';
import { installTransport, type TransportReply } from '../../api/mocks/testTransport.mock';
import { PermissionRoute } from '../../../src/auth/ProtectedRoute';
import { PANEL_ACCESS } from '../../../src/auth/panelAccess';
import { selectEstablishment, useActiveEstablishmentId } from '../../../src/dashboard/activeVenue';
import { SettingsPage } from '../../../src/pages/dashboard/SettingsPage';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

vi.mock('../../../src/auth/guardMode', () => ({ authzGuardEnabled: true }));
vi.mock('../../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: initialStateData.status2, user: { displayName: initialStateData.displayName } }),
}));
vi.mock('../../../src/dashboard/useOwnerCourts', () => ({
  useOwnerCourts: () => ({
    venues: [
      { id: initialStateData.estId, name: initialStateData.name, groups: ['owner'] },
      { id: initialStateData.estId2, name: initialStateData.name3, groups: ['owner'] },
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

function renderSettings(failure?: TransportReply) {
  transport.setHandler(({ url, params }) => {
    if (url === '/auth/me/permissions') {
      const id = params.establishmentId;
      if (failure && id === 'est-2') return failure;
      return {
        status: 200,
        data: {
          version: 'v1', establishmentId: id, role: sampleData.role, membershipStatus: sampleData.membershipStatus,
          permissions: {
            'establishment:update': 'establishment',
            'membership:read': id === 'est-2' ? 'establishment' : 'own',
          },
        },
      };
    }
    if (url?.startsWith('/establishments/')) return makeHttp200Null();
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
    selectEstablishment(mockSelectEstablishment);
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
    act(() => selectEstablishment(mockSelectEstablishment2));
    expect((await screen.findByRole('link', teamLink)).getAttribute('href')).toBe('/panel/equipo');
    expect(screen.getByDisplayValue('Sede Sur')).toBeTruthy();
    const ids = transport.requests.filter(r => r.url === '/auth/me/permissions')
      .map(r => r.params.establishmentId);
    expect([...new Set(ids)]).toEqual(['est-1', 'est-2']);
  });

  it.each(makeCases())('bloquea el acceso tras un $status y permite reintentar', async ({ status, message }) => {
    selectEstablishment(mockSelectEstablishment2);
    const failure = { status, data: { code: mockCode, message } };
    const recover = renderSettings(failure);
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(screen.queryByRole('link', teamLink)).toBeNull();
    recover();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('link', teamLink)).toBeTruthy();
  });
});
