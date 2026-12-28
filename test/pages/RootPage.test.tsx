/** @vitest-environment jsdom */
import {
  makeAnonymousAuth,
  makeCases,
  makeLoadingAuth,
  makeAuthenticatedAuth,
} from './mocks/RootPage.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  auth: { status: 'anonymous' as 'anonymous' | 'authenticated' | 'loading' },
  preview: false,
  memberships: { memberships: [] as Array<{ establishmentId: string; role: string }>, isLoading: false, error: null as unknown, refetch: vi.fn() },
  needsOnboarding: false,
}));

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => state.auth }));
vi.mock('../../src/auth/routePreview', () => ({ routesPreviewOpen: () => state.preview }));
vi.mock('../../src/auth/useMemberships', () => ({ useMemberships: () => state.memberships }));
vi.mock('../../src/auth/managedEstablishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/auth/managedEstablishments')>();
  return { ...actual, needsEstablishmentOnboarding: () => state.needsOnboarding };
});
vi.mock('../../src/components/MembershipsLoadError', () => ({
  MembershipsLoadError: ({ onRetry }: { onRetry: () => void }) => (
    <button type="button" onClick={onRetry}>
      reintentar sedes
    </button>
  ),
}));
vi.mock('../../src/pages/HomePage', () => ({ HomePage: () => <p>cuenta del jugador</p> }));
vi.mock('../../src/pages/public/WelcomePage', () => ({ WelcomePage: () => <p>presentación</p> }));

import { CREATE_ESTABLISHMENT_PATH } from '../../src/auth/managedEstablishments';
import { RootPage } from '../../src/pages/RootPage';

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  state.auth = makeAnonymousAuth();
  state.preview = false;
  state.needsOnboarding = false;
  state.memberships = { memberships: [], isLoading: false, error: null, refetch: vi.fn() };
});

function renderRoot() {
  return render(
    <MemoryRouter initialEntries={makeCases()}>
      <Routes>
        <Route path="/" element={<RootPage />} />
        <Route path={CREATE_ESTABLISHMENT_PATH} element={<p>alta de sede</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RootPage', () => {
  it('mientras resuelve la sesión muestra el cargador de página', () => {
    state.auth = makeLoadingAuth();
    renderRoot();
    expect(screen.getByText('Cargando…')).toBeTruthy();
  });

  it('sin sesión muestra la presentación pública', () => {
    renderRoot();
    expect(screen.getByText('presentación')).toBeTruthy();
  });

  it('con sesión y vista previa muestra la cuenta sin consultar sedes', () => {
    state.auth = makeAuthenticatedAuth();
    state.preview = true;
    renderRoot();
    expect(screen.getByText('cuenta del jugador')).toBeTruthy();
  });

  it('con sesión y sedes cargando explica qué está esperando', () => {
    state.auth = makeAuthenticatedAuth();
    state.memberships = { memberships: [], isLoading: true, error: null, refetch: vi.fn() };
    renderRoot();
    expect(screen.getByText('Cargando tu cuenta…')).toBeTruthy();
  });

  it('un fallo de membresías se puede reintentar', async () => {
    const refetch = vi.fn();
    state.auth = makeAuthenticatedAuth();
    state.memberships = { memberships: [], isLoading: false, error: new Error('x'), refetch };
    renderRoot();

    screen.getByRole('button', { name: 'reintentar sedes' }).click();
    expect(refetch).toHaveBeenCalled();
  });

  it('sin sede activa redirige al alta de establecimiento', () => {
    state.auth = makeAuthenticatedAuth();
    state.needsOnboarding = true;
    renderRoot();
    expect(screen.getByText('alta de sede')).toBeTruthy();
  });

  it('con sede activa muestra la cuenta del jugador', () => {
    state.auth = makeAuthenticatedAuth();
    renderRoot();
    expect(screen.getByText('cuenta del jugador')).toBeTruthy();
  });
});
