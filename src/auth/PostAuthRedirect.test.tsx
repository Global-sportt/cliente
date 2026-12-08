/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { MyEstablishment } from '../api/establishments';
import { CREATE_ESTABLISHMENT_PATH } from './managedEstablishments';
import { PostAuthRedirect } from './PostAuthRedirect';

vi.mock('./routePreview', () => ({ routesPreviewOpen: () => false }));

const membershipsState: {
  memberships: MyEstablishment[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
} = {
  memberships: [],
  isLoading: false,
  error: null,
  refetch: vi.fn(),
};

vi.mock('./useMemberships', () => ({
  useMemberships: () => membershipsState,
}));

function renderRedirect() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<PostAuthRedirect />} />
          <Route path={CREATE_ESTABLISHMENT_PATH} element={<p>onboarding</p>} />
          <Route path="/panel" element={<p>panel</p>} />
          <Route path="/" element={<p>inicio</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PostAuthRedirect', () => {
  it('muestra reintento si falla la carga de membresías', () => {
    membershipsState.isLoading = false;
    membershipsState.error = new Error('network');
    membershipsState.memberships = [];
    renderRedirect();
    expect(screen.getByRole('button', { name: /reintentar/i })).toBeTruthy();
  });

  it('redirige a onboarding sin sedes', async () => {
    membershipsState.isLoading = false;
    membershipsState.error = null;
    membershipsState.memberships = [];
    renderRedirect();
    expect(await screen.findByText('onboarding')).toBeTruthy();
  });

  it('redirige al inicio para jugadores', async () => {
    membershipsState.isLoading = false;
    membershipsState.error = null;
    membershipsState.memberships = [
      {
        id: 'e1',
        name: 'Sede',
        slug: 'sede',
        status: 'active',
        groups: ['player'],
      },
    ];
    renderRedirect();
    expect(await screen.findByText('inicio')).toBeTruthy();
  });
});