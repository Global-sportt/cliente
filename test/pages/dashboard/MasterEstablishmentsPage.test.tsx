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
import type {
  EstablishmentDetail,
  EstablishmentLifecycleStatus,
} from '../../../src/api/establishments';
import { establishmentKeys } from '../../../src/api/establishments';
import type { EstablishmentMembership } from '../../../src/api/venue';

const master = vi.hoisted(() => ({
  isMaster: true,
  checking: false,
  users: [],
  error: null as unknown,
  denied: false,
}));

const api = vi.hoisted(() => ({
  fetchAdminEstablishments: vi.fn(),
  updateAdminEstablishmentStatus: vi.fn(),
  fetchMemberships: vi.fn(),
}));

vi.mock('../../../src/dashboard/useMasterAccess', () => ({
  useMasterAccess: () => master,
}));

// Sin reintentos: las queries de la página piden `shouldRetry` explícito.
vi.mock('../../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/client')>();
  return { ...actual, shouldRetry: () => false };
});

vi.mock('../../../src/api/establishments', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../../src/api/establishments')>();
  return {
    ...actual,
    fetchAdminEstablishments: api.fetchAdminEstablishments,
    updateAdminEstablishmentStatus: api.updateAdminEstablishmentStatus,
  };
});

vi.mock('../../../src/api/venue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/venue')>();
  return { ...actual, fetchMemberships: api.fetchMemberships };
});

import { MasterEstablishmentsPage } from '../../../src/pages/dashboard/MasterEstablishmentsPage';

const baseVenue: EstablishmentDetail = {
  id: 'e1',
  name: 'Sede Norte',
  slug: 'sede-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  status: 'active',
  address: 'Calle 10 # 20-30',
  city: 'Barranquilla',
  description: 'Canchas sintéticas con cubierta.',
  createdAt: '2026-01-01T00:00:00Z',
};

const suspendedVenue: EstablishmentDetail = {
  ...baseVenue,
  id: 'e2',
  name: 'Sede Sur',
  slug: 'sede-sur',
  status: 'suspended',
  address: null,
  city: 'Cali',
  description: null,
};

const pendingVenue: EstablishmentDetail = {
  ...baseVenue,
  id: 'e3',
  name: 'Sede Paz',
  slug: 'sede-paz',
  status: 'pending',
  address: 'Avenida 3 # 4-5',
  city: 'Medellín',
  description: 'Sede en aprovisionamiento.',
};

function membership(
  id: string,
  groups: string[],
  displayName: string,
  status = 'active',
): EstablishmentMembership {
  return {
    id,
    userId: `user-${id}`,
    establishmentId: 'e1',
    status,
    user: { email: `${id}@sede.test`, displayName },
    groups: groups.map((slug) => ({ slug, name: slug })),
  };
}

const memberships: Record<string, EstablishmentMembership[]> = {
  e1: [
    membership('ana', ['owner'], 'Ana Dueña'),
    membership('luis', ['staff'], 'Luis Staff'),
  ],
  e2: [],
  e3: [],
};

let venues: EstablishmentDetail[];

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/panel/admin/establecimientos']}>
        <MasterEstablishmentsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

function cardFor(name: string): HTMLElement {
  const heading = screen.getByRole('heading', { name });
  const article = heading.closest('article');
  if (!article) throw new Error(`No se encontró la tarjeta de ${name}`);
  return article;
}

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  master.isMaster = true;
  master.checking = false;
  master.error = null;
  master.denied = false;
  venues = [{ ...baseVenue }, { ...suspendedVenue }, { ...pendingVenue }];
  api.fetchAdminEstablishments.mockImplementation(() =>
    Promise.resolve(venues.map((venue) => ({ ...venue }))),
  );
  api.updateAdminEstablishmentStatus.mockImplementation(
    (id: string, status: EstablishmentLifecycleStatus) => {
      const updated = venues.find((venue) => venue.id === id);
      if (!updated) return Promise.reject(new Error('Sede inexistente'));
      venues = venues.map((venue) =>
        venue.id === id ? { ...venue, status } : venue,
      );
      return Promise.resolve({ ...updated, status });
    },
  );
  api.fetchMemberships.mockImplementation((id: string) =>
    Promise.resolve(memberships[id] ?? []),
  );
});

describe('MasterEstablishmentsPage', () => {
  it('lista todas las sedes con descripción, ubicación, propietario y estado', async () => {
    renderPage();

    expect(await screen.findByText('Canchas sintéticas con cubierta.')).toBeTruthy();
    expect(screen.getByText('Sede en aprovisionamiento.')).toBeTruthy();
    expect(screen.getByText('Calle 10 # 20-30, Barranquilla')).toBeTruthy();
    expect(screen.getByText('Avenida 3 # 4-5, Medellín')).toBeTruthy();
    expect(screen.getByText('Cali')).toBeTruthy();
    expect(screen.getByText('Sin descripción registrada.')).toBeTruthy();
    expect(await screen.findByText('Ana Dueña')).toBeTruthy();
    expect(screen.getByText('Activo')).toBeTruthy();
    expect(screen.getByText('Suspendido')).toBeTruthy();
    expect(screen.getByText('Pendiente')).toBeTruthy();

    const activa = cardFor('Sede Norte');
    const suspendida = cardFor('Sede Sur');
    const pendiente = cardFor('Sede Paz');

    expect(within(activa).getByRole('button', { name: 'Desactivar' })).toBeTruthy();
    expect(within(suspendida).getByRole('button', { name: 'Activar' })).toBeTruthy();
    expect(within(pendiente).queryByRole('button')).toBeNull();
    expect(
      within(pendiente).getByText(
        'Estado pendiente: aún no se puede activar ni desactivar.',
      ),
    ).toBeTruthy();
    expect(within(pendiente).getByText('Sin propietario activo')).toBeTruthy();
  });

  it('avisa cuando no se pudo cargar el propietario de una sede', async () => {
    api.fetchMemberships.mockImplementation((id: string) =>
      id === 'e3'
        ? Promise.reject(new Error('Sin permiso'))
        : Promise.resolve(memberships[id] ?? []),
    );

    renderPage();

    expect(
      await screen.findByText('No se pudo cargar el propietario'),
    ).toBeTruthy();
  });

  it('desactiva una sede activa tras confirmar en el diálogo', async () => {
    const client = renderPage();

    await screen.findByRole('heading', { name: 'Sede Norte' });
    client.setQueryData(establishmentKeys.detail('e1'), { ...baseVenue });
    expect(api.fetchAdminEstablishments).toHaveBeenCalledTimes(1);
    fireEvent.click(
      within(cardFor('Sede Norte')).getByRole('button', { name: 'Desactivar' }),
    );

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Desactivar establecimiento')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Desactivar' }));

    await waitFor(() =>
      expect(api.updateAdminEstablishmentStatus).toHaveBeenCalledWith(
        'e1',
        'suspended',
      ),
    );
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() =>
      expect(api.fetchAdminEstablishments).toHaveBeenCalledTimes(2),
    );
    expect(
      client.getQueryState(establishmentKeys.detail('e1'))?.isInvalidated,
    ).toBe(true);

    const activa = cardFor('Sede Norte');
    expect(await within(activa).findByRole('button', { name: 'Activar' })).toBeTruthy();
    expect(within(activa).getByText('Suspendido')).toBeTruthy();
  });

  it('activa una sede suspendida tras confirmar', async () => {
    renderPage();

    await screen.findByRole('heading', { name: 'Sede Sur' });
    fireEvent.click(
      within(cardFor('Sede Sur')).getByRole('button', { name: 'Activar' }),
    );

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Activar establecimiento')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Activar' }));

    await waitFor(() =>
      expect(api.updateAdminEstablishmentStatus).toHaveBeenCalledWith(
        'e2',
        'active',
      ),
    );
    const suspendida = cardFor('Sede Sur');
    expect(
      await within(suspendida).findByRole('button', { name: 'Desactivar' }),
    ).toBeTruthy();
  });

  it('cancelar el diálogo no cambia el estado', async () => {
    renderPage();

    await screen.findByRole('heading', { name: 'Sede Norte' });
    fireEvent.click(
      within(cardFor('Sede Norte')).getByRole('button', { name: 'Desactivar' }),
    );

    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.updateAdminEstablishmentStatus).not.toHaveBeenCalled();
    expect(
      within(cardFor('Sede Norte')).getByRole('button', { name: 'Desactivar' }),
    ).toBeTruthy();
  });

  it('muestra en el diálogo el error de la API si falla el cambio', async () => {
    api.updateAdminEstablishmentStatus.mockRejectedValue(
      new Error('No se pudo cambiar el estado.'),
    );
    renderPage();

    await screen.findByRole('heading', { name: 'Sede Norte' });
    fireEvent.click(
      within(cardFor('Sede Norte')).getByRole('button', { name: 'Desactivar' }),
    );

    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Desactivar' }));

    expect(
      await within(dialog).findByText('No pudimos completar la solicitud.'),
    ).toBeTruthy();
  });

  it('niega la vista y no consulta sedes a quien no es maestro', () => {
    master.isMaster = false;
    master.denied = true;
    renderPage();

    expect(screen.getByText('Tu cuenta no tiene permiso de maestro.')).toBeTruthy();
    expect(screen.queryByText('Sede Norte')).toBeNull();
    expect(api.fetchAdminEstablishments).not.toHaveBeenCalled();
  });

  it('muestra el estado vacío cuando no hay sedes registradas', async () => {
    venues = [];
    renderPage();

    expect(
      await screen.findByText('Todavía no hay establecimientos registrados.'),
    ).toBeTruthy();
  });

  it('muestra el error del listado de sedes', async () => {
    api.fetchAdminEstablishments.mockRejectedValue(new Error('Falla de red'));
    renderPage();

    expect(await screen.findByText('Falla de red')).toBeTruthy();
  });
});

