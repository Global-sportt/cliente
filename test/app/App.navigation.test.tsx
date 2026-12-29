/** @vitest-environment jsdom */
import {
  mockRenderAt,
  mockRenderAt2,
  mockRenderAt3,
  mockRenderAt4,
  mockRenderAt5,
} from './mocks/App.navigation.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Registro de rutas real (`App`): la integración del sitio público con el
 * portal solo se puede comprobar aquí, porque cada slice por separado tiene
 * su propio router de prueba.
 *
 * Se visitante anónimo: el asistente de alta y el sitio conviven sin
 * duplicarse ni taparse.
 */

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: initialStateData.status, user: null }),
}));

import App from '../../src/App';

function renderAt(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Cabecera del sitio público: solo existe dentro de `PublicLayout`. */
function siteNav() {
  return screen.queryByRole('navigation', { name: 'Navegación del sitio' });
}

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('rutas integradas', () => {
  it('/crear-establecimiento abre el asistente de alta, no el sitio', () => {
    renderAt(mockRenderAt);

    expect(
      screen.getByRole('heading', { name: 'Crea tu establecimiento' }),
    ).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Pasos del alta' })).toBeTruthy();
    expect(siteNav()).toBeNull();
  });

  it('la ruta anterior del alta redirige al asistente', () => {
    renderAt(mockRenderAt2);

    expect(
      screen.getByRole('heading', { name: 'Crea tu establecimiento' }),
    ).toBeTruthy();
    expect(siteNav()).toBeNull();
  });

  it('/usar-la-app es una página del sitio, fuera del asistente', () => {
    renderAt(mockRenderAt3);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Global Sport en tu teléfono' }),
    ).toBeTruthy();
    expect(siteNav()).not.toBeNull();
    expect(screen.queryByRole('list', { name: 'Pasos del alta' })).toBeNull();
  });

  it('la portada anónima es la bienvenida pública', () => {
    renderAt(mockRenderAt4);

    expect(siteNav()).not.toBeNull();
    expect(screen.queryByRole('list', { name: 'Pasos del alta' })).toBeNull();
  });

  it('una ruta desconocida no cae en el asistente y conserva el sitio público', () => {
    renderAt(mockRenderAt5);

    expect(screen.getByRole('heading', { name: 'Esta página no existe' })).toBeTruthy();
    expect(siteNav()).not.toBeNull();
    expect(screen.queryByRole('list', { name: 'Pasos del alta' })).toBeNull();
  });
});
