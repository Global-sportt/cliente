/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicUser } from '../../api/types';
import { PREVIEW_USER } from '../../auth/routePreview';

const auth = vi.hoisted(() => ({ user: { id: 'user-1', displayName: 'Ana', email: 'ana@mock.test' } }));
const master = vi.hoisted(() => ({
  isMaster: true,
  checking: false,
  users: [] as PublicUser[],
  error: null as unknown,
  denied: false,
}));
const api = vi.hoisted(() => ({ setUserPassword: vi.fn() }));

vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock('../../dashboard/useMasterAccess', () => ({ useMasterAccess: () => master }));
vi.mock('../../api/adminUsers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/adminUsers')>();
  return { ...actual, setUserPassword: api.setUserPassword };
});

import { PasswordsPage } from './PasswordsPage';

afterEach(cleanup);

const users: PublicUser[] = [
  {
    ...PREVIEW_USER,
    id: 'user-1',
    email: 'ana@mock.test',
    displayName: 'Ana Pérez',
    status: 'active',
    emailVerified: true,
    avatarUrl: null,
    locale: 'es-CO',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    ...PREVIEW_USER,
    id: 'user-2',
    email: 'beto@mock.test',
    displayName: 'Beto Ruiz',
    status: 'suspended',
    emailVerified: true,
    avatarUrl: null,
    locale: 'es-CO',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/panel/contrasenas']}>
        <PasswordsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PasswordsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    master.isMaster = true;
    master.checking = false;
    master.users = users;
    master.error = null;
    master.denied = false;
    api.setUserPassword.mockResolvedValue({ message: 'Contraseña actualizada' });
  });

  it('espera la comprobación del maestro', () => {
    master.checking = true;
    renderPage();

    expect(screen.getByText('Comprobando el acceso del maestro…')).toBeTruthy();
    expect(screen.queryByText('Contraseñas')).toBeNull();
  });

  it('explica cuando la cuenta no es maestra', () => {
    master.isMaster = false;
    master.denied = true;
    renderPage();

    expect(screen.getByText('Tu cuenta no tiene permiso de maestro.')).toBeTruthy();
  });

  it('filtra usuarios y cambia la contraseña', async () => {
    renderPage();

    expect(screen.getByText('Ana Pérez')).toBeTruthy();
    expect(screen.getByText('Beto Ruiz')).toBeTruthy();
    expect(screen.getByText('Tú')).toBeTruthy();
    expect(screen.getByText('Suspendida')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('Nombre o correo'), {
      target: { value: 'beto' },
    });

    expect(screen.queryByText('Ana Pérez')).toBeNull();
    fireEvent.click(screen.getByText('Beto Ruiz'));

    expect(
      (screen.getByRole('button', { name: 'Cambiar contraseña' }) as HTMLButtonElement).disabled,
    ).toBe(false);

    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'frase-segura-123' },
    });
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
      target: { value: 'frase-segura-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    await waitFor(() =>
      expect(api.setUserPassword).toHaveBeenCalledWith('user-2', 'frase-segura-123'),
    );
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      'Contraseña actualizada',
    );
  });

  it('valida que las contraseñas coincidan antes de enviar', async () => {
    renderPage();
    fireEvent.click(screen.getByText('Beto Ruiz'));

    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'frase-segura-123' },
    });
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
      target: { value: 'frase-segura-124' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(await screen.findByText('Las contraseñas no coinciden.')).toBeTruthy();
    expect(api.setUserPassword).not.toHaveBeenCalled();
  });

  it('avisa si la búsqueda no encuentra usuarios', () => {
    renderPage();

    fireEvent.change(screen.getByPlaceholderText('Nombre o correo'), {
      target: { value: 'zzz' },
    });

    expect(screen.getByText('No hay usuarios con ese criterio.')).toBeTruthy();
  });
});
