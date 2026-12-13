/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EstablishmentMembership } from '../../api/venue';

const api = vi.hoisted(() => ({
  addMembership: vi.fn(),
  updateMembership: vi.fn(),
}));

vi.mock('../../api/memberships', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/memberships')>();
  return {
    ...actual,
    addMembership: api.addMembership,
    updateMembership: api.updateMembership,
  };
});

const perms = vi.hoisted(() => ({
  read: true,
  manage: true,
  platform: false,
}));

vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string, options?: { scope?: string }) =>
      options?.scope === 'tenant' &&
      (code === 'membership:read' ? perms.read : perms.manage),
    snapshot: { isPlatformAdmin: perms.platform },
  }),
}));

const venue = vi.hoisted(() => ({
  establishmentId: 'est-1' as string | null,
  memberships: {
    data: [] as EstablishmentMembership[],
    isPending: false,
    isError: false,
    isSuccess: true,
    error: null as unknown,
    refetch: vi.fn(),
  },
}));

vi.mock('../../dashboard/useVenueData', () => ({
  useVenueData: () => ({
    establishmentId: venue.establishmentId,
    memberships: venue.memberships,
  }),
}));

vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({ venues: [], establishmentId: venue.establishmentId }),
}));

import { TeamPage } from './TeamPage';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  perms.read = true;
  perms.manage = true;
  perms.platform = false;
  venue.establishmentId = 'est-1';
  venue.memberships = {
    data: [
      membership('m-owner', 'owner', 'active', 'Dora Dueña'),
      membership('m-admin', 'staff', 'active', 'Ana Admin'),
      membership('m-sus', 'staff', 'suspended', 'Sara Suspendida'),
    ],
    isPending: false,
    isError: false,
    isSuccess: true,
    error: null,
    refetch: vi.fn(),
  };
});

function membership(
  id: string,
  role: 'owner' | 'staff',
  status: 'active' | 'suspended' | 'invited',
  name: string,
): EstablishmentMembership {
  return {
    id,
    userId: `user-${id}`,
    establishmentId: 'est-1',
    status,
    user: { email: `${id}@sede.test`, displayName: name },
    groups: [{ slug: role, name: role }],
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TeamPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function rowOf(name: string): HTMLElement {
  const cell = screen.getByText(name);
  const row = cell.closest('tr');
  if (!row) throw new Error(`Sin fila para ${name}`);
  return row;
}

describe('TeamPage', () => {
  it('lista miembros con rol, estado y resumen', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Equipo de la sede' })).toBeTruthy();
    expect(within(rowOf('Ana Admin')).getByText('Administrador')).toBeTruthy();
    expect(within(rowOf('Dora Dueña')).getByText('Dueño')).toBeTruthy();
    expect(within(rowOf('Sara Suspendida')).getByText('Suspendido')).toBeTruthy();
    expect(screen.getByText('Membresías activas').previousSibling?.textContent).toBe('2');
  });

  it('da de alta con UUID y grupo staff', async () => {
    api.addMembership.mockResolvedValue(membership('m-new', 'staff', 'invited', 'Nuevo'));
    renderPage();

    fireEvent.change(screen.getByLabelText('Identificador del usuario'), {
      target: { value: '3f8a2c94-1b7d-4e55-9a0c-4c2f1f2a9b71' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar al equipo' }));

    await waitFor(() =>
      expect(api.addMembership).toHaveBeenCalledWith('est-1', {
        userId: '3f8a2c94-1b7d-4e55-9a0c-4c2f1f2a9b71',
        groupSlug: 'staff',
      }),
    );
    expect(await screen.findByText('Membresía creada. El usuario ya puede entrar a la sede.')).toBeTruthy();
  });

  it('rechaza un identificador que no es UUID sin llamar a la API', () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Identificador del usuario'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar al equipo' }));

    expect(
      screen.getByRole('alert').textContent,
    ).toContain('identificador (UUID)');
    expect(api.addMembership).not.toHaveBeenCalled();
  });

  it('confirma la baja por desactivación y envía status suspended', async () => {
    api.updateMembership.mockResolvedValue(membership('m-admin', 'staff', 'suspended', 'Ana Admin'));
    renderPage();

    fireEvent.click(within(rowOf('Ana Admin')).getByRole('button', { name: 'Desactivar' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/dejará de operar en la sede/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Desactivar' }));

    await waitFor(() =>
      expect(api.updateMembership).toHaveBeenCalledWith(
        'est-1',
        'm-admin',
        expect.objectContaining({ status: 'suspended' }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).toBeNull(),
    );
  });

  it('no permite desactivar al último dueño activo', () => {
    renderPage();

    const button = within(rowOf('Dora Dueña')).getByRole('button', {
      name: 'Desactivar',
    });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute('title')).toContain('al menos un dueño activo');
  });

  it('muestra solo lectura sin membership:manage', () => {
    perms.manage = false;
    renderPage();

    expect(screen.queryByRole('button', { name: 'Agregar al equipo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Desactivar' })).toBeNull();
    expect(screen.getByText(/no administrarlo/)).toBeTruthy();
  });

  it('explica la falta de permiso de lectura', () => {
    perms.read = false;
    renderPage();

    expect(screen.getByRole('alert').textContent).toContain(
      'no tiene permiso para ver el equipo',
    );
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('muestra el vacío cuando la sede no tiene equipo', () => {
    venue.memberships = {
      ...venue.memberships,
      data: [],
      isSuccess: true,
    };
    renderPage();

    expect(screen.getByText('Esta sede todavía no tiene administradores.')).toBeTruthy();
  });

  it('filtra por búsqueda', () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'ana' } });

    expect(screen.getByText('Ana Admin')).toBeTruthy();
    expect(screen.queryByText('Dora Dueña')).toBeNull();
  });
});
