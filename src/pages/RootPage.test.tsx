/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  auth: { status: 'anonymous' as 'anonymous' | 'authenticated' | 'loading' },
  preview: false,
  memberships: { memberships: [] as Array<{ establishmentId: string; role: string }>, isLoading: false, error: null as unknown, refetch: vi.fn() },
  needsOnboarding: false,
}));

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => state.auth }));
vi.mock('../auth/routePreview', () => ({ routesPreviewOpen: () => state.preview }));
vi.mock('../auth/useMemberships', () => ({ useMemberships: () => state.memberships }));
vi.mock('../auth/managedEstablishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../auth/managedEstablishments')>();
  return { ...actual, needsEstablishmentOnboarding: () => state.needsOnboarding };
});
vi.mock('../components/MembershipsLoadError', () => ({
  MembershipsLoadError: ({ onRetry }: { onRetry: () => void }) => (
    <button type="button" onClick={onRetry}>
      reintentar sedes
    </button>
  ),
}));
vi.mock('./HomePage', () => ({ HomePage: () => <p>cuenta del jugador</p> }));
vi.mock('./PresentationPage', () => ({ PresentationPage: () => <p>presentación</p> }));

import { CREATE_ESTABLISHMENT_PATH } from '../auth/managedEstablishments';
import { RootPage } from './RootPage';

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  state.auth = { status: 'anonymous' };
  state.preview = false;
  state.needsOnboarding = false;
  state.memberships = { memberships: [], isLoading: false, error: null, refetch: vi.fn() };
});

function renderRoot() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<RootPage />} />
        <Route path={CREATE_ESTABLISHMENT_PATH} element={<p>alta de sede</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RootPage', () => {
  it('mientras resuelve la sesión muestra el cargador de página', () => {
    state.auth = { status: 'loading' };
    renderRoot();
    expect(screen.getByText('Cargando…')).toBeTruthy();
  });

  it('sin sesión muestra la presentación pública', () => {
    renderRoot();
    expect(screen.getByText('presentación')).toBeTruthy();
  });

  it('con sesión y vista previa muestra la cuenta sin consultar sedes', () => {
    state.auth = { status: 'authenticated' };
    state.preview = true;
    renderRoot();
    expect(screen.getByText('cuenta del jugador')).toBeTruthy();
  });

  it('con sesión y sedes cargando explica qué está esperando', () => {
    state.auth = { status: 'authenticated' };
    state.memberships = { memberships: [], isLoading: true, error: null, refetch: vi.fn() };
    renderRoot();
    expect(screen.getByText('Cargando tu cuenta…')).toBeTruthy();
  });

  it('un fallo de membresías se puede reintentar', async () => {
    const refetch = vi.fn();
    state.auth = { status: 'authenticated' };
    state.memberships = { memberships: [], isLoading: false, error: new Error('x'), refetch };
    renderRoot();

    screen.getByRole('button', { name: 'reintentar sedes' }).click();
    expect(refetch).toHaveBeenCalled();
  });

  it('sin sede activa redirige al alta de establecimiento', () => {
    state.auth = { status: 'authenticated' };
    state.needsOnboarding = true;
    renderRoot();
    expect(screen.getByText('alta de sede')).toBeTruthy();
  });

  it('con sede activa muestra la cuenta del jugador', () => {
    state.auth = { status: 'authenticated' };
    renderRoot();
    expect(screen.getByText('cuenta del jugador')).toBeTruthy();
  });
});
