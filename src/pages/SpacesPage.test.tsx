/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpaceAvailability, SpaceSummary } from '../api/establishments';

const api = vi.hoisted(() => ({
  fetchMyEstablishments: vi.fn(),
  fetchEstablishment: vi.fn(),
  fetchSpaces: vi.fn(),
  fetchSpaceAvailability: vi.fn(),
  createSpace: vi.fn(),
  updateSpace: vi.fn(),
  replaceOperatingHours: vi.fn(),
  fetchOperatingHours: vi.fn(),
}));

/**
 * `true` en la prueba que ejercita el PATCH real sobre el adaptador diferido:
 * ahí lo que se verifica es el cliente HTTP (sesión y descarte de la respuesta
 * tardía), no el doble del módulo.
 */
const realCalls = vi.hoisted(() => ({ updateSpace: false }));

vi.mock('../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/establishments')>();
  return {
    ...actual,
    fetchMyEstablishments: api.fetchMyEstablishments,
    fetchEstablishment: api.fetchEstablishment,
    fetchSpaces: api.fetchSpaces,
    fetchSpaceAvailability: api.fetchSpaceAvailability,
    createSpace: api.createSpace,
    updateSpace: (
      establishmentId: string,
      spaceId: string,
      input: Parameters<typeof actual.updateSpace>[2],
    ) =>
      realCalls.updateSpace
        ? actual.updateSpace(establishmentId, spaceId, input)
        : api.updateSpace(establishmentId, spaceId, input),
    replaceOperatingHours: api.replaceOperatingHours,
    fetchOperatingHours: api.fetchOperatingHours,
  };
});

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ user: { displayName: 'Ana Pérez', email: 'ana@mock.test' } }),
}));

import { ApiError, login, logout } from '../api/client';
import { installTransport } from '../api/testTransport';
import { SpacesPage } from './SpacesPage';

/** Promesa con resolvedor manual: sostiene una respuesta en vuelo. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolver) => {
    resolve = resolver;
  });
  return { promise, resolve };
}

afterEach(cleanup);

const space1: SpaceSummary = {
  id: 'space-1',
  name: 'Cancha Norte',
  slug: 'norte',
  sport: 'futbol5',
  slotMinutes: 60,
  bufferMinutes: 10,
  basePriceMinor: '4500000',
  status: 'active',
  presentationImageUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  operatingHours: [],
};

const space2: SpaceSummary = {
  ...space1,
  id: 'space-2',
  name: 'Cancha Sur',
  slug: 'sur',
  status: 'maintenance',
  basePriceMinor: null,
};

const availability: SpaceAvailability = {
  date: '2026-12-05',
  timezone: 'America/Bogota',
  currency: 'COP',
  spaceId: 'space-1',
  slots: [
    {
      startsAt: '2026-12-05T15:00:00.000Z',
      endsAt: '2026-12-05T16:00:00.000Z',
      priceMinor: '4500000',
      currency: 'COP',
      available: true,
    },
    {
      startsAt: '2026-12-05T16:00:00.000Z',
      endsAt: '2026-12-05T17:00:00.000Z',
      priceMinor: '0',
      currency: 'COP',
      available: false,
    },
  ],
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/panel/est-1/espacios']}>
        <Routes>
          <Route path="/panel/:establishmentId/espacios" element={<SpacesPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { client };
}

describe('SpacesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    realCalls.updateSpace = false;
    api.fetchMyEstablishments.mockResolvedValue([
      { id: 'est-1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['owner'] },
    ]);
    api.fetchEstablishment.mockResolvedValue({
      id: 'est-1',
      name: 'Sede Norte',
      slug: 'norte',
      timezone: 'America/Bogota',
      currency: 'COP',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    api.fetchSpaces.mockResolvedValue([space1, space2]);
    api.fetchSpaceAvailability.mockResolvedValue(availability);
    api.createSpace.mockImplementation((_id: string, input: Partial<SpaceSummary>) =>
      Promise.resolve({ ...space1, id: 'space-new', ...input }),
    );
    api.updateSpace.mockImplementation(
      (_id: string, spaceId: string, input: Partial<SpaceSummary>) =>
        Promise.resolve({ ...space1, ...input, id: spaceId }),
    );
    api.replaceOperatingHours.mockResolvedValue([]);
  });

  it('lista las canchas y muestra las franjas libres de la primera', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    expect(screen.getAllByText('Cancha Norte').length).toBeGreaterThan(0);
    expect(screen.getByText('/norte')).toBeTruthy();
    expect(screen.getByText('Activa')).toBeTruthy();
    expect(screen.getByText('Mantenimiento')).toBeTruthy();
    expect(screen.getByText('$ 45.000')).toBeTruthy();

    expect(await screen.findByText('10:00 – 11:00')).toBeTruthy();
    expect(screen.getByText('Disponible')).toBeTruthy();
    expect(screen.getByText('No disponible')).toBeTruthy();
    expect(screen.getByText('Sin tarifa configurada')).toBeTruthy();
    expect(api.fetchSpaceAvailability).toHaveBeenCalledWith(
      'est-1',
      'space-1',
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    );
  });

  it('valida el formulario y crea una cancha con la tarifa en unidades menores', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Cancha Norte' });

    fireEvent.click(screen.getByRole('button', { name: 'Nueva cancha' }));
    expect(screen.getByRole('heading', { name: 'Nueva cancha' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    expect(screen.getByText('El nombre de la cancha es obligatorio.')).toBeTruthy();
    expect(screen.getByText('El deporte es obligatorio.')).toBeTruthy();
    expect(api.createSpace).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
      target: { value: 'Cancha Nueva' },
    });
    fireEvent.change(screen.getByLabelText('Deporte'), {
      target: { value: 'Fútbol 7' },
    });
    fireEvent.change(screen.getByLabelText('Tarifa base por hora (COP)'), {
      target: { value: '45000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(api.createSpace).toHaveBeenCalledTimes(1));
    expect(api.createSpace).toHaveBeenCalledWith('est-1', {
      name: 'Cancha Nueva',
      sport: 'Fútbol 7',
      slotMinutes: 60,
      bufferMinutes: 0,
      status: 'active',
      basePriceMinor: 4500000,
    });
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Nueva cancha' })).toBeNull(),
    );
  });

  it('edita una cancha con los valores actuales', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Cancha Norte' });

    fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0]);

    expect(screen.getByRole('heading', { name: 'Editar cancha' })).toBeTruthy();
    expect((screen.getByLabelText('Nombre de la cancha') as HTMLInputElement).value).toBe(
      'Cancha Norte',
    );

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
      target: { value: 'Cancha Norte 1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(api.updateSpace).toHaveBeenCalledTimes(1));
    expect(api.updateSpace).toHaveBeenCalledWith(
      'est-1',
      'space-1',
      expect.objectContaining({ name: 'Cancha Norte 1' }),
    );
  });

  it('muestra el error de campo que devuelve la API', async () => {
    api.createSpace.mockRejectedValue(
      new ApiError(400, {
        status: 400,
        code: 'VALIDATION',
        message: 'Revisa los datos',
        details: [{ field: 'name' }],
      }),
    );
    renderPage();
    await screen.findByRole('heading', { name: 'Cancha Norte' });

    fireEvent.click(screen.getByRole('button', { name: 'Nueva cancha' }));
    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
      target: { value: 'Cancha Nueva' },
    });
    fireEvent.change(screen.getByLabelText('Deporte'), { target: { value: 'Tenis' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    expect(await screen.findByText('Revisa este campo.')).toBeTruthy();
    expect(screen.getByText('Revisa los datos')).toBeTruthy();
  });

  it('consulta la disponibilidad de otra cancha y otra fecha', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Cancha Norte' });

    fireEvent.change(screen.getByLabelText('Fecha'), {
      target: { value: '2026-12-10' },
    });

    await waitFor(() =>
      expect(api.fetchSpaceAvailability).toHaveBeenCalledWith(
        'est-1',
        'space-1',
        '2026-12-10',
      ),
    );

    fireEvent.change(screen.getByLabelText('Cancha'), {
      target: { value: 'space-2' },
    });

    await waitFor(() =>
      expect(api.fetchSpaceAvailability).toHaveBeenCalledWith(
        'est-1',
        'space-2',
        '2026-12-10',
      ),
    );
  });

  it('sin canchas invita a crear la primera', async () => {
    api.fetchSpaces.mockResolvedValue([]);
    renderPage();

    expect(
      await screen.findByText(/Esta sede todavía no tiene canchas/),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Crear la primera cancha' })).toBeTruthy();
    expect(screen.getByText('Crea una cancha para consultar su disponibilidad.')).toBeTruthy();
    expect(api.fetchSpaceAvailability).not.toHaveBeenCalled();
  });

  it('una membresía de solo lectura no puede crear ni editar', async () => {
    api.fetchMyEstablishments.mockResolvedValue([
      { id: 'est-1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['staff'] },
    ]);
    renderPage();

    expect(
      await screen.findByText(/Tu membresía es de solo lectura/),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Nueva cancha' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Ver disponibilidad' })).toHaveLength(2);
  });

  it('sin membresía activa niega el acceso a la sede', async () => {
    api.fetchMyEstablishments.mockResolvedValue([
      { id: 'est-1', name: 'Sede Norte', slug: 'norte', status: 'invited', groups: ['owner'] },
    ]);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'No puedes ver esta sede' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a mis sedes' })).toBeTruthy();
    expect(api.fetchSpaces).not.toHaveBeenCalled();
  });

  it('muestra el error de canchas y reintenta', async () => {
    const failure = new ApiError(500, {
      status: 500,
      code: 'INTERNAL',
      message: 'No pudimos cargar las canchas',
    });
    api.fetchSpaces.mockRejectedValueOnce(failure).mockRejectedValueOnce(failure);
    renderPage();

    expect(
      await screen.findByText('No pudimos cargar las canchas', {}, { timeout: 3000 }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(screen.getAllByText('Cancha Norte').length).toBeGreaterThan(0));
  });

  it('avisa cuando la sede no está activa', async () => {
    api.fetchEstablishment.mockResolvedValue({
      id: 'est-1',
      name: 'Sede Norte',
      slug: 'norte',
      timezone: 'America/Bogota',
      currency: 'COP',
      status: 'suspended',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    renderPage();

    expect(
      await screen.findByText(/Esta sede está suspendida/),
    ).toBeTruthy();
  });

  it('reconsulta la disponibilidad de la cancha ya seleccionada al guardar su tarifa', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Cancha Norte' });
    // La primera cancha ya está consultada: guardarla no cambia la selección.
    expect(await screen.findByText('10:00 – 11:00')).toBeTruthy();
    const callsBefore = api.fetchSpaceAvailability.mock.calls.length;

    fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0]);
    fireEvent.change(screen.getByLabelText('Tarifa base por hora (COP)'), {
      target: { value: '50000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(api.updateSpace).toHaveBeenCalledTimes(1));
    // Guardar la tarifa cambia el precio de las franjas: la disponibilidad de
    // la cancha seleccionada se vuelve a pedir sin esperar otro cambio.
    await waitFor(() =>
      expect(api.fetchSpaceAvailability.mock.calls.length).toBe(callsBefore + 1),
    );
    expect(api.fetchSpaceAvailability).toHaveBeenLastCalledWith(
      'est-1',
      'space-1',
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    );
  });

  it('no cierra el editor ni cambia la selección si la sesión cambió al guardar', async () => {
    const transport = installTransport(({ url, data }) => {
      if (url === '/auth/login') {
        const body = JSON.parse(String(data ?? '{}')) as { email?: string };
        return {
          status: 200,
          data: { user: { id: body.email ?? 'user-1' }, accessToken: 'tok' },
        };
      }
      if (url === '/auth/logout') return { status: 204 };
      throw new Error(`Solicitud inesperada: ${url}`);
    });
    // El PATCH queda en vuelo mientras otra cuenta entra en la pestaña.
    const gate = deferred<SpaceSummary>();
    api.updateSpace.mockImplementation(() => gate.promise);

    try {
      await login('ana@test.com', 'secreta');
      renderPage();
      await screen.findByRole('heading', { name: 'Cancha Norte' });

      fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0]);
      fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
        target: { value: 'Cancha Norte 1' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
      await waitFor(() => expect(api.updateSpace).toHaveBeenCalledTimes(1));

      await logout();
      await login('beto@test.com', 'secreta');
      gate.resolve({ ...space1, name: 'Cancha Norte 1' });

      expect(
        await screen.findByText(/La sesión cambió durante la operación/),
      ).toBeTruthy();
      // La respuesta llegó tarde para esta vista: el editor sigue abierto y la
      // página no adopta la cancha guardada por la cuenta anterior.
      expect(screen.getByRole('heading', { name: 'Editar cancha' })).toBeTruthy();
      expect((screen.getByLabelText('Cancha') as HTMLSelectElement).value).toBe(
        'space-1',
      );
    } finally {
      await logout();
      transport.restore();
    }
  });

  it('con el PATCH real la respuesta tardía de otra cuenta es SESSION_CHANGED y no toca el editor', async () => {
    realCalls.updateSpace = true;
    // El PATCH real queda en vuelo mientras otra cuenta entra en la pestaña.
    const gate = deferred<{ status: number; data?: unknown }>();
    const transport = installTransport((request) => {
      const url = request.url ?? '';
      const method = (request.method ?? 'get').toLowerCase();
      if (url === '/auth/login') {
        const body = JSON.parse(String(request.data ?? '{}')) as { email?: string };
        const account = body.email ?? 'user-1';
        return {
          status: 200,
          data: { user: { id: account }, accessToken: `tok-${account}` },
        };
      }
      if (url === '/auth/logout') return { status: 204 };
      if (url === '/establishments/est-1/spaces/space-1' && method === 'patch') {
        return gate.promise;
      }
      throw new Error(`Solicitud inesperada: ${method} ${url}`);
    });

    try {
      await login('ana@test.com', 'secreta');
      const { client } = renderPage();
      await screen.findByRole('heading', { name: 'Cancha Norte' });

      fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0]);
      fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
        target: { value: 'Cancha Norte 1' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

      // El PATCH sale con la credencial de la cuenta que abrió el editor.
      const patches = await waitFor(() => {
        const sent = transport.requests.filter(
          (request) => (request.method ?? '').toLowerCase() === 'patch',
        );
        expect(sent).toHaveLength(1);
        return sent;
      });
      expect(patches[0]!.url).toBe('/establishments/est-1/spaces/space-1');
      expect(patches[0]!.headers.get('Authorization')).toBe(
        'Bearer tok-ana@test.com',
      );

      await logout();
      await login('beto@test.com', 'secreta');
      gate.resolve({ status: 200, data: { ...space1, name: 'Cancha Norte 1' } });

      // El 200 ya no pertenece a la sesión que lo pidió: el cliente la
      // descarta como SESSION_CHANGED y la página no adopta la cancha que
      // guardó la cuenta anterior; el editor sigue abierto con sus valores.
      const sessionError = await waitFor(() => {
        const failed = client
          .getMutationCache()
          .getAll()
          .find((mutation) => mutation.state.status === 'error');
        expect(failed).toBeTruthy();
        return failed!.state.error;
      });
      expect(sessionError).toBeInstanceOf(ApiError);
      expect((sessionError as ApiError).code).toBe('SESSION_CHANGED');
      expect(
        await screen.findByText('La sesión cambió durante la solicitud.'),
      ).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'Editar cancha' })).toBeTruthy();
      expect((screen.getByLabelText('Cancha') as HTMLSelectElement).value).toBe(
        'space-1',
      );
    } finally {
      realCalls.updateSpace = false;
      await logout();
      transport.restore();
    }
  });

  it('usa la estructura y los estados del portal, sin cambiar el alta', async () => {
    renderPage();

    const heading = await screen.findByRole('heading', { name: 'Sede Norte' });
    const page = heading.closest('.dash-page') as HTMLElement;
    expect(page).toBeTruthy();
    expect(heading.closest('.dash-page-head')).toBeTruthy();

    // Tarjetas del portal para canchas y disponibilidad.
    expect(screen.getByRole('heading', { name: 'Canchas' }).closest('.dash-card')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Disponibilidad por fecha' }).closest('.dash-card'),
    ).toBeTruthy();

    // El alta sigue abriendo el mismo formulario y creando con la API.
    fireEvent.click(screen.getByRole('button', { name: 'Nueva cancha' }));
    const form = await screen.findByRole('heading', { name: 'Nueva cancha' });
    expect(form.closest('.dash-card')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
      target: { value: 'Cancha Nueva' },
    });
    fireEvent.change(screen.getByLabelText('Deporte'), {
      target: { value: 'Fútbol 7' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(api.createSpace).toHaveBeenCalledTimes(1));
    expect(api.createSpace.mock.calls[0]![1]).toEqual(
      expect.objectContaining({ name: 'Cancha Nueva' }),
    );
  });
});
