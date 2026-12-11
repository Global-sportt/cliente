/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ fetchMyEstablishments: vi.fn() }));

vi.mock('../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/establishments')>();
  return { ...actual, fetchMyEstablishments: api.fetchMyEstablishments };
});
vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ user: { displayName: 'Ana', email: 'ana@mock.test' } }),
}));

import { ApiError } from '../api/client';
import { PanelPage } from './PanelPage';

afterEach(cleanup);

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/panel']}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Routes>
          <Route path="/panel" element={<PanelPage />} />
          <Route path="/panel/:id/espacios" element={<p>espacios de la sede</p>} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const venue = (id: string, status: 'active' | 'invited', groups: string[]) => ({
  id,
  name: `Sede ${id}`,
  slug: id,
  status,
  groups,
});

describe('PanelPage', () => {
  beforeEach(() => {
    api.fetchMyEstablishments.mockReset();
  });

  it('con una sola sede activa entra directo a sus espacios', async () => {
    api.fetchMyEstablishments.mockResolvedValue([venue('e1', 'active', ['owner'])]);

    renderPage();

    expect(await screen.findByText('espacios de la sede')).toBeTruthy();
  });

  it('con varias sedes deja elegir y lista las inactivas', async () => {
    api.fetchMyEstablishments.mockResolvedValue([
      venue('e1', 'active', ['owner']),
      venue('e2', 'active', ['staff']),
      venue('e3', 'invited', ['owner']),
    ]);

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Elige una sede' })).toBeTruthy();
    expect(screen.getByText('Sede e1')).toBeTruthy();
    expect(screen.getByText('Dueño')).toBeTruthy();
    expect(screen.getByText('Staff')).toBeTruthy();
    expect(screen.getByText('Membresías sin activar')).toBeTruthy();
    expect(screen.getByText('Invitada')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Gestionar espacios' })).toHaveLength(2);
  });

  it('sin sedes activas explica el siguiente paso', async () => {
    api.fetchMyEstablishments.mockResolvedValue([venue('e3', 'invited', ['owner'])]);

    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Tu cuenta todavía no tiene una sede asignada' }),
    ).toBeTruthy();
    expect(screen.getByText('Membresías sin activar')).toBeTruthy();
  });

  it('muestra el error y permite reintentar', async () => {
    const failure = new ApiError(500, {
      status: 500,
      code: 'INTERNAL',
      message: 'No pudimos cargar tus sedes',
    });
    api.fetchMyEstablishments
      .mockRejectedValueOnce(failure)
      .mockRejectedValueOnce(failure)
      .mockResolvedValue([venue('e1', 'active', ['owner'])]);

    renderPage();

    expect(await screen.findByText('No pudimos cargar tus sedes', {}, { timeout: 4000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(screen.getByText('espacios de la sede')).toBeTruthy());
  });
});
