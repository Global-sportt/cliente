/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getAuthProviders: vi.fn(),
  startGoogleOAuth: vi.fn(),
}));

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    getAuthProviders: api.getAuthProviders,
    startGoogleOAuth: api.startGoogleOAuth,
  };
});

import { AuthLayout } from './AuthLayout';
import { GoogleButton } from './GoogleButton';
import { ProviderDivider } from './ProviderDivider';

afterEach(cleanup);

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('GoogleButton y ProviderDivider', () => {
  beforeEach(() => {
    api.getAuthProviders.mockReset();
    api.startGoogleOAuth.mockReset();
  });

  it('no pinta nada mientras consulta los proveedores', () => {
    api.getAuthProviders.mockReturnValue(new Promise(() => {}));

    const { container } = render(<GoogleButton />
    , { wrapper });

    expect(container.textContent).toBe('');
  });

  it('pinta el botón de Google y arranca el OAuth', async () => {
    api.getAuthProviders.mockResolvedValue({ google: true });

    render(<GoogleButton label="Entrar con Google" />, { wrapper });

    const button = await screen.findByRole('button', { name: 'Entrar con Google' });
    fireEvent.click(button);

    expect(api.startGoogleOAuth).toHaveBeenCalledTimes(1);
  });

  it('conserva la ruta de origen al arrancar el OAuth', async () => {
    api.getAuthProviders.mockResolvedValue({ google: true });

    render(<GoogleButton returnTo="/panel/reservas" />, { wrapper });

    fireEvent.click(await screen.findByRole('button', { name: 'Continuar con Google' }));

    expect(api.startGoogleOAuth).toHaveBeenCalledWith('/panel/reservas');
  });

  it('no pinta el divisor si Google no está configurado', async () => {
    api.getAuthProviders.mockResolvedValue({ google: false });

    const { container } = render(<ProviderDivider />, { wrapper });

    await waitFor(() => expect(api.getAuthProviders).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('pinta el divisor cuando Google está disponible', async () => {
    api.getAuthProviders.mockResolvedValue({ google: true });

    render(<ProviderDivider label="o" />, { wrapper });

    expect(await screen.findByText('o')).toBeTruthy();
    expect(document.querySelector('.divider-orb')).not.toBeNull();
  });
});

describe('AuthLayout', () => {
  it('pinta el hero y el contenido de la tarjeta', () => {
    render(
      <AuthLayout>
        <p>Formulario de acceso</p>
      </AuthLayout>,
    );

    expect(screen.getByText('Formulario de acceso')).toBeTruthy();
    expect(
      screen.getByAltText('Global Sport. Reserva, juega y disfruta tu deporte favorito.'),
    ).toBeTruthy();
  });
});
