/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  establishmentKeys,
  type EstablishmentDetail,
} from '../../api/establishments';
import { EstablecimientosPage } from './EstablecimientosPage';

const api = vi.hoisted(() => ({
  fetchEstablishment: vi.fn(),
  updateEstablishment: vi.fn(),
  rotateTransferKey: vi.fn(),
}));

vi.mock('../../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/establishments')>();
  return {
    ...actual,
    fetchEstablishment: api.fetchEstablishment,
    updateEstablishment: api.updateEstablishment,
    rotateTransferKey: api.rotateTransferKey,
  };
});

const dashboardApi = vi.hoisted(() => ({ useOwnerDashboard: vi.fn() }));

vi.mock('../../dashboard/useOwnerDashboard', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../dashboard/useOwnerDashboard')>();
  return { ...actual, useOwnerDashboard: dashboardApi.useOwnerDashboard };
});

// Permisos por prueba: el perfil y la llave son permisos independientes.
const permissions = vi.hoisted(() => ({
  profile: true,
  transferKey: false,
}));

vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'establishment:transfer-key'
        ? permissions.transferKey
        : permissions.profile,
  }),
}));

function venue(overrides: Record<string, unknown> = {}) {
  return {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    active: true,
    href: '/panel/est-1/espacios',
    city: 'Cali',
    courts: 1,
    reservations: 2,
    pending: false,
    failed: false,
    ...overrides,
  };
}

function detail(overrides: Partial<EstablishmentDetail> = {}): EstablishmentDetail {
  return {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    timezone: 'America/Bogota',
    currency: 'COP',
    status: 'active',
    address: 'Calle 1',
    city: 'Cali',
    contactPhone: '3001234567',
    transferKey: 'llave-secreta',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function renderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/panel/establecimientos"
            element={<EstablecimientosPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { client };
}

beforeEach(() => {
  api.fetchEstablishment.mockReset();
  api.updateEstablishment.mockReset();
  api.rotateTransferKey.mockReset();
  api.fetchEstablishment.mockResolvedValue(detail());
  api.updateEstablishment.mockResolvedValue(detail());
  permissions.profile = true;
  permissions.transferKey = false;
  dashboardApi.useOwnerDashboard.mockReturnValue({
    pending: false,
    hasVenues: true,
    venues: [
      venue(),
      venue({ id: 'est-2', name: 'Cancha Sur', href: '/panel/est-2/espacios' }),
    ],
  });
});

afterEach(cleanup);

describe('mis establecimientos: editor de la sede que enlaza el checklist', () => {
  it('abre el editor de la sede del parámetro y guarda contra esa sede', async () => {
    renderAt('/panel/establecimientos?editar=est-1');

    const address = (await screen.findByLabelText('Dirección')) as HTMLInputElement;
    expect(address.value).toBe('Calle 1');
    expect(api.fetchEstablishment).toHaveBeenCalledWith('est-1');

    fireEvent.change(address, { target: { value: 'Calle 2' } });
    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar datos de la sede' }),
    );

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    // La sede del editor, no la primera del panel ni otra.
    expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
      address: 'Calle 2',
    });
  });

  it('abre el editor de la segunda sede cuando el checklist apunta a ella', async () => {
    api.fetchEstablishment.mockResolvedValue(
      detail({ id: 'est-2', name: 'Cancha Sur', address: 'Carrera 5' }),
    );

    renderAt('/panel/establecimientos?editar=est-2');

    const address = (await screen.findByLabelText('Dirección')) as HTMLInputElement;
    expect(address.value).toBe('Carrera 5');
    expect(api.fetchEstablishment).toHaveBeenCalledWith('est-2');
  });

  it('no abre el editor de una sede ajena y oculta la llave sin permiso', async () => {
    renderAt('/panel/establecimientos?editar=ajena');

    expect(await screen.findByText('Cancha Norte')).toBeTruthy();
    expect(screen.queryByLabelText('Dirección')).toBeNull();
    expect(document.body.textContent).not.toContain('llave-secreta');
  });

  it('abre el editor con el botón de la tarjeta', async () => {
    renderAt('/panel/establecimientos');

    const buttons = screen.getAllByRole('button', {
      name: 'Editar datos de la sede',
    });
    fireEvent.click(buttons[1]);

    const address = (await screen.findByLabelText('Dirección')) as HTMLInputElement;
    expect(address.value).toBe('Calle 1');
    expect(api.fetchEstablishment).toHaveBeenLastCalledWith('est-2');
  });

  it('no revierte la ciudad de un refetch al editar la dirección', async () => {
    const { client } = renderAt('/panel/establecimientos?editar=est-1');

    const address = (await screen.findByLabelText('Dirección')) as HTMLInputElement;
    const city = screen.getByLabelText('Ciudad') as HTMLInputElement;
    expect(city.value).toBe('Cali');

    // Otra pestaña cambió la ciudad y el detalle se refresca.
    api.fetchEstablishment.mockResolvedValue(detail({ city: 'Bogotá' }));
    await client.invalidateQueries({
      queryKey: establishmentKeys.detail('est-1'),
    });
    await waitFor(() => expect(city.value).toBe('Bogotá'));

    fireEvent.change(address, { target: { value: 'Calle 2' } });
    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar datos de la sede' }),
    );

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
      address: 'Calle 2',
    });
  });

  it('permite rotar la llave sin permiso para editar el perfil', async () => {
    permissions.profile = false;
    permissions.transferKey = true;
    renderAt('/panel/establecimientos?editar=est-1');

    const address = (await screen.findByLabelText('Dirección')) as HTMLInputElement;
    expect(address.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Llave de transferencia'), {
      target: { value: 'llave-nueva' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar datos de la sede' }),
    );

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    expect(api.rotateTransferKey).toHaveBeenCalledWith('est-1', 'llave-nueva');
    expect(api.updateEstablishment).not.toHaveBeenCalled();
  });
});
