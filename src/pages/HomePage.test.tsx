/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  status: 'authenticated',
  user: {
    id: 'u1',
    email: 'ana@mock.test',
    displayName: 'Ana Pérez',
    emailVerified: true,
    avatarUrl: null as string | null,
    locale: 'es-CO',
    status: 'active',
    createdAt: '2026-01-15T00:00:00.000Z',
  },
  logout: vi.fn(),
  logoutAll: vi.fn(),
}));
const api = vi.hoisted(() => ({ fetchMe: vi.fn() }));

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    status: auth.status,
    user: auth.user,
    logout: auth.logout,
    logoutAll: auth.logoutAll,
  }),
}));

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return { ...actual, fetchMe: api.fetchMe };
});

import { HomePage } from './HomePage';

afterEach(cleanup);

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <QueryClientProvider client={new QueryClient()}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<p>página de login</p>} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('HomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.status = 'authenticated';
    auth.user = {
      id: 'u1',
      email: 'ana@mock.test',
      displayName: 'Ana Pérez',
      emailVerified: true,
      avatarUrl: null,
      locale: 'es-CO',
      status: 'active',
      createdAt: '2026-01-15T00:00:00.000Z',
    };
    api.fetchMe.mockResolvedValue(auth.user);
    auth.logout.mockResolvedValue(undefined);
    auth.logoutAll.mockResolvedValue({ message: 'ok' });
  });

  it('pinta el perfil y el estado de verificación', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Hola, Ana.' })).toBeTruthy();
    expect(screen.getByText('ana@mock.test')).toBeTruthy();
    expect(screen.getByText('Verificado')).toBeTruthy();
    expect(screen.getAllByText('Ana Pérez').length).toBeGreaterThan(0);
    expect(screen.getByText('es-CO')).toBeTruthy();
    expect(screen.getByText('Sesión protegida')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver al panel' }).getAttribute('href')).toBe(
      '/panel',
    );
  });

  it('cierra la sesión y navega al login', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    await waitFor(() => expect(auth.logout).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('página de login')).toBeTruthy();
  });

  it('pide confirmación antes de cerrar todas las sesiones', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar todas las sesiones' }));

    expect(confirm).toHaveBeenCalled();
    expect(auth.logoutAll).not.toHaveBeenCalled();

    confirm.mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar todas las sesiones' }));

    await waitFor(() => expect(auth.logoutAll).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('página de login')).toBeTruthy();
    confirm.mockRestore();
  });

  it('muestra el error si falla el cierre de sesión', async () => {
    auth.logout.mockRejectedValue(new Error('No se pudo cerrar'));
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    expect(await screen.findByText('No se pudo cerrar')).toBeTruthy();
  });

  it('usa la foto de perfil cuando existe', () => {
    auth.user = { ...auth.user, avatarUrl: 'https://cdn.mock/ana.png' };
    api.fetchMe.mockResolvedValue(auth.user);
    renderPage();

    const image = document.querySelector('.avatar') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('https://cdn.mock/ana.png');
  });
});
