/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpaceSummary } from '../../api/establishments';
import { login, logout } from '../../api/client';
import { installTransport } from '../../api/testTransport';

const granted = vi.hoisted(() => new Set<string>());

vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) => granted.has(code),
    permissions: {},
    membershipStatus: 'active',
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    snapshot: null,
  }),
}));

const api = vi.hoisted(() => ({
  createSpace: vi.fn(),
  updateSpace: vi.fn(),
  replaceOperatingHours: vi.fn(),
}));

/**
 * `true` en las pruebas que necesitan el `createSpace` real sobre el adaptador
 * diferido: ahí lo que se ejercita es el cliente HTTP (sesión y descarte de la
 * respuesta tardía), no el doble de módulo.
 */
const realCalls = vi.hoisted(() => ({ createSpace: false }));

vi.mock('../../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/establishments')>();
  return {
    ...actual,
    createSpace: (establishmentId: string, input: Parameters<typeof actual.createSpace>[1]) =>
      realCalls.createSpace
        ? actual.createSpace(establishmentId, input)
        : api.createSpace(establishmentId, input),
    updateSpace: api.updateSpace,
    replaceOperatingHours: api.replaceOperatingHours,
  };
});

/** Consulta del listado de la sede: cuenta los refetches que dispara el alta. */
const probe = vi.hoisted(() => ({ fetchSpaces: vi.fn() }));

const uploads = vi.hoisted(() => ({
  uploadSpaceImage: vi.fn(),
}));

vi.mock('../../api/uploads', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/uploads')>();
  return {
    ...actual,
    uploadSpaceImage: uploads.uploadSpaceImage,
  };
});

import { CourtForm } from './CourtForm';
import { useQuery } from '@tanstack/react-query';
import { establishmentKeys } from '../../api/establishments';

/** Observador del listado de la sede: solo sirve para contar refetches. */
function SpacesProbe() {
  useQuery({
    queryKey: establishmentKeys.spaces('est-1'),
    queryFn: () => probe.fetchSpaces(),
  });
  return null;
}

const space: SpaceSummary = {
  id: 'space-1',
  name: 'Cancha Norte',
  slug: 'norte',
  sport: 'futbol5',
  presentationImageUrl: null,
  slotMinutes: 60,
  bufferMinutes: 0,
  basePriceMinor: '4500000',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 1320 }],
};

function renderForm(
  target: SpaceSummary | null = null,
  options: { establishmentId?: string; probe?: boolean; strict?: boolean } = {},
) {
  const onSaved = vi.fn();
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (establishmentId: string) => {
    const content = (
      <QueryClientProvider client={client}>
        {options.probe ? <SpacesProbe /> : null}
        <CourtForm
          establishmentId={establishmentId}
          currency="COP"
          space={target}
          onClose={onClose}
          onSaved={onSaved}
        />
      </QueryClientProvider>
    );
    // StrictMode monta, limpia y vuelve a montar los efectos: la variante que
    // lo usa comprueba que la instancia sigue viva después de esa limpieza.
    return options.strict ? <StrictMode>{content}</StrictMode> : content;
  };
  const view = render(tree(options.establishmentId ?? 'est-1'));
  return {
    onSaved,
    onClose,
    client,
    /** Cambia la sede del formulario sin desmontarlo. */
    rerender: (establishmentId: string) => view.rerender(tree(establishmentId)),
    unmount: () => view.unmount(),
  };
}

const ticket = {
  uploadUrl: 'https://r2.example.com/signed',
  method: 'PUT' as const,
  headers: { 'Content-Type': 'image/png' },
  key: 'establishments/est-1/spaces/space-1/x.png',
  publicUrl: 'https://cdn.example.com/establishments/est-1/x.png',
  expiresAt: '2026-12-05T12:15:00.000Z',
  maxBytes: 20971520,
};

beforeEach(() => {
  vi.clearAllMocks();
  granted.clear();
  realCalls.createSpace = false;
  probe.fetchSpaces.mockResolvedValue([]);
  api.createSpace.mockImplementation((_id: string, input: Partial<SpaceSummary>) =>
    Promise.resolve({ ...space, id: 'space-new', ...input }),
  );
  api.updateSpace.mockImplementation(
    (_id: string, spaceId: string, patch: Partial<SpaceSummary>) =>
      Promise.resolve({ ...space, ...patch, id: spaceId }),
  );
  api.replaceOperatingHours.mockResolvedValue([]);
  uploads.uploadSpaceImage.mockResolvedValue(ticket.publicUrl);
});

afterEach(cleanup);

describe('CourtForm: permisos y foto', () => {
  it('no expone el formulario de edición sin space:update', () => {
    granted.add('space:create');
    granted.add('schedule:manage');
    renderForm(space);

    expect(screen.getByText(/no tiene permiso para editar canchas/)).toBeTruthy();
    expect(screen.queryByLabelText('Nombre de la cancha')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull();
  });

  it('no expone el formulario de alta sin space:create', () => {
    granted.add('space:update');
    renderForm(null);

    expect(screen.getByText(/no tiene permiso para crear canchas/)).toBeTruthy();
    expect(screen.queryByLabelText('Nombre de la cancha')).toBeNull();
  });

  it('deja la grilla en solo lectura sin schedule:manage y no la guarda', async () => {
    granted.add('space:update');
    granted.add('establishment:update');
    const { onSaved } = renderForm(space);

    expect(screen.getByText(/Necesitas schedule:manage para editar la grilla/)).toBeTruthy();
    expect(
      (screen.getByLabelText('Abrir lunes') as HTMLInputElement).disabled,
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(api.updateSpace).toHaveBeenCalled();
    expect(api.replaceOperatingHours).not.toHaveBeenCalled();
  });

  it('crea la cancha con la grilla cuando hay ambos permisos', async () => {
    granted.add('space:create');
    granted.add('schedule:manage');
    const { onSaved } = renderForm(null);

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
      target: { value: 'Cancha Sur' },
    });
    fireEvent.change(screen.getByLabelText('Deporte'), {
      target: { value: 'futbol5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(api.createSpace).toHaveBeenCalledWith(
      'est-1',
      expect.objectContaining({ name: 'Cancha Sur' }),
    );
    // El alta guarda la grilla semanal completa en la cancha recién creada:
    // lunes a sábado 08:00–22:00 y el domingo apagado por defecto.
    expect(api.replaceOperatingHours).toHaveBeenCalledWith('est-1', 'space-new', [
      { dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 1320 },
      { dayOfWeek: 2, opensAtMinutes: 480, closesAtMinutes: 1320 },
      { dayOfWeek: 3, opensAtMinutes: 480, closesAtMinutes: 1320 },
      { dayOfWeek: 4, opensAtMinutes: 480, closesAtMinutes: 1320 },
      { dayOfWeek: 5, opensAtMinutes: 480, closesAtMinutes: 1320 },
      { dayOfWeek: 6, opensAtMinutes: 480, closesAtMinutes: 1320 },
    ]);
  });

  it('guarda los días y las horas elegidos al crear la cancha', async () => {
    granted.add('space:create');
    granted.add('schedule:manage');
    const { onSaved } = renderForm(null);

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
      target: { value: 'Cancha Sur' },
    });
    fireEvent.change(screen.getByLabelText('Deporte'), {
      target: { value: 'futbol5' },
    });
    // Martes apagado y lunes de 09:00 a 18:00: la grilla sigue al formulario.
    fireEvent.click(screen.getByLabelText('Abrir martes'));
    fireEvent.change(screen.getByLabelText('Apertura lunes'), {
      target: { value: '09:00' },
    });
    fireEvent.change(screen.getByLabelText('Cierre lunes'), {
      target: { value: '18:00' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const hours = api.replaceOperatingHours.mock.calls[0]![2] as Array<{
      dayOfWeek: number;
      opensAtMinutes: number;
      closesAtMinutes: number;
    }>;
    expect(hours).toEqual([
      { dayOfWeek: 1, opensAtMinutes: 540, closesAtMinutes: 1080 },
      { dayOfWeek: 3, opensAtMinutes: 480, closesAtMinutes: 1320 },
      { dayOfWeek: 4, opensAtMinutes: 480, closesAtMinutes: 1320 },
      { dayOfWeek: 5, opensAtMinutes: 480, closesAtMinutes: 1320 },
      { dayOfWeek: 6, opensAtMinutes: 480, closesAtMinutes: 1320 },
    ]);
  });

  it('sube la foto con la firma del servicio de gestión y guarda la URL pública', async () => {
    granted.add('space:update');
    granted.add('schedule:manage');
    granted.add('establishment:update');
    const { onSaved } = renderForm(space);

    const file = new File([new Uint8Array([1, 2, 3])], 'cancha.png', {
      type: 'image/png',
    });
    fireEvent.change(screen.getByLabelText('Subir foto de la cancha'), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    // El formulario delega la firma y el PUT en el contrato de gestión y solo
    // guarda la URL pública que devuelve el ticket.
    expect(uploads.uploadSpaceImage).toHaveBeenCalledWith('est-1', 'space-1', file);
    expect(api.updateSpace).toHaveBeenCalledWith('est-1', 'space-1', {
      presentationImageUrl: ticket.publicUrl,
    });
  });

  it('no guarda la foto ni da el alta por buena si la sesión cambia durante la subida', async () => {
    granted.add('space:update');
    granted.add('schedule:manage');
    granted.add('establishment:update');
    const transport = installTransport(({ url }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: { user: { id: 'user-1' }, accessToken: 'tok-1' },
        };
      }
      if (url === '/auth/logout') return { status: 204 };
      throw new Error(`Solicitud inesperada: ${url}`);
    });
    // La subida firmada no pasa por el cliente del portal: el cambio de sesión
    // ocurre durante el PUT y solo lo ve el propio formulario.
    uploads.uploadSpaceImage.mockImplementation(async () => {
      await logout();
      await login('ana@test.com', 'secreta');
      return ticket.publicUrl;
    });

    try {
      const { onSaved } = renderForm(space);
      const file = new File([new Uint8Array([1, 2, 3])], 'cancha.png', {
        type: 'image/png',
      });
      fireEvent.change(screen.getByLabelText('Subir foto de la cancha'), {
        target: { files: [file] },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

      expect(
        await screen.findByText(/La sesión cambió durante la operación/),
      ).toBeTruthy();
      await waitFor(() =>
        expect(uploads.uploadSpaceImage).toHaveBeenCalledTimes(1),
      );
      // La URL pública del ticket no se escribe en la cancha: el PATCH de la
      // foto no sale con la sesión nueva.
      expect(api.updateSpace).not.toHaveBeenCalledWith('est-1', 'space-1', {
        presentationImageUrl: ticket.publicUrl,
      });
      expect(api.replaceOperatingHours).not.toHaveBeenCalled();
      expect(onSaved).not.toHaveBeenCalled();

      // La guardia local del formulario frena el reintento: no hay escrituras
      // nuevas con la sesión del envío, que ya no es la vigente.
      const patchesBeforeRetry = api.updateSpace.mock.calls.length;
      expect(patchesBeforeRetry).toBe(1);
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy(),
      );
      expect(api.updateSpace).toHaveBeenCalledTimes(patchesBeforeRetry);
      expect(uploads.uploadSpaceImage).toHaveBeenCalledTimes(1);
      expect(onSaved).not.toHaveBeenCalled();
    } finally {
      await logout();
      transport.restore();
    }
  });

  it('no adopta la cancha creada si la sesión cambió durante el alta', async () => {
    granted.add('space:create');
    const transport = installTransport(({ url }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: { user: { id: 'user-1' }, accessToken: 'tok-1' },
        };
      }
      if (url === '/auth/logout') return { status: 204 };
      throw new Error(`Solicitud inesperada: ${url}`);
    });
    // El cambio ocurre dentro del POST de alta: la cancha llega creada, pero
    // ya no pertenece a la sesión que envió el formulario.
    let firstCreate = true;
    api.createSpace.mockImplementation(async () => {
      if (firstCreate) {
        firstCreate = false;
        await logout();
        await login('ana@test.com', 'secreta');
      }
      return { ...space, id: 'space-new' };
    });

    try {
      const { onSaved } = renderForm(null);
      fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
        target: { value: 'Cancha Sur' },
      });
      fireEvent.change(screen.getByLabelText('Deporte'), {
        target: { value: 'futbol5' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

      expect(
        await screen.findByText(/La sesión cambió durante la operación/),
      ).toBeTruthy();
      expect(onSaved).not.toHaveBeenCalled();
      expect(api.createSpace).toHaveBeenCalledTimes(1);
      // Sin `createdRef` la cancha a medias no se PATCHea: ni en el reintento
      // ni en un envío nuevo bajo otra sesión.
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy(),
      );
      expect(api.updateSpace).not.toHaveBeenCalled();
      expect(api.createSpace).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

      await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
      // Un envío nuevo vuelve a crear en vez de adoptar la cancha anterior.
      expect(api.createSpace).toHaveBeenCalledTimes(2);
      expect(api.updateSpace).not.toHaveBeenCalled();
    } finally {
      await logout();
      transport.restore();
    }
  });

  it('rechaza un archivo que no es imagen sin pedir la firma', async () => {
    granted.add('space:update');
    granted.add('schedule:manage');
    granted.add('establishment:update');
    renderForm(space);

    const file = new File(['hola'], 'notas.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText('Subir foto de la cancha'), {
      target: { files: [file] },
    });

    expect(await screen.findByText('Usa una imagen JPG, PNG o WebP.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(api.updateSpace).toHaveBeenCalled());
    expect(uploads.uploadSpaceImage).not.toHaveBeenCalled();
    // El motivo sigue visible después de guardar.
    expect(screen.getByText('Usa una imagen JPG, PNG o WebP.')).toBeTruthy();
  });

  it('no ofrece subir la foto sin establishment:update', () => {
    granted.add('space:update');
    granted.add('schedule:manage');
    renderForm(space);

    expect(screen.queryByLabelText('Subir foto de la cancha')).toBeNull();
    expect(
      screen.getByText('Necesitas establishment:update para subir la foto.'),
    ).toBeTruthy();
  });
});

/** Promesa con resolvedor manual: sostiene una respuesta en vuelo. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolver) => {
    resolve = resolver;
  });
  return { promise, resolve };
}

/** Transporte mínimo de sesión: entra y sale con la cuenta que se le pide. */
function sessionTransport() {
  return installTransport(({ url, data }) => {
    if (url === '/auth/login') {
      const body = JSON.parse(String(data ?? '{}')) as { email?: string };
      const account = body.email ?? 'user-1';
      return {
        status: 200,
        data: { user: { id: account }, accessToken: `tok-${account}` },
      };
    }
    if (url === '/auth/logout') return { status: 204 };
    throw new Error(`Solicitud inesperada: ${url}`);
  });
}

function pickPhoto() {
  const file = new File([new Uint8Array([1, 2, 3])], 'cancha.png', {
    type: 'image/png',
  });
  fireEvent.change(screen.getByLabelText('Subir foto de la cancha'), {
    target: { files: [file] },
  });
}

function fillNewSpace() {
  fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
    target: { value: 'Cancha Sur' },
  });
  fireEvent.change(screen.getByLabelText('Deporte'), {
    target: { value: 'futbol5' },
  });
}

describe('CourtForm · alta parcial y respuestas tardías', () => {
  it('invalida el listado de origen aunque falle la foto y el reintento no repite el alta', async () => {
    granted.add('space:create');
    granted.add('schedule:manage');
    granted.add('establishment:update');
    uploads.uploadSpaceImage
      .mockRejectedValueOnce(new Error('La foto no se pudo subir.'))
      .mockResolvedValue(ticket.publicUrl);
    const { onSaved } = renderForm(null, { probe: true });

    fillNewSpace();
    pickPhoto();
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    // El alta quedó en la API aunque la foto fallara: el error se conserva...
    expect(await screen.findByText('La foto no se pudo subir.')).toBeTruthy();
    expect(api.createSpace).toHaveBeenCalledTimes(1);
    // ...y el listado de la sede se refresca igual, sin esperar al reintento.
    await waitFor(() =>
      expect(probe.fetchSpaces.mock.calls.length).toBeGreaterThanOrEqual(2),
    );
    expect(onSaved).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    // El reintento reusa la cancha creada: un PATCH, nunca un segundo POST.
    expect(api.createSpace).toHaveBeenCalledTimes(1);
    expect(api.updateSpace).toHaveBeenCalledWith('est-1', 'space-new', {
      presentationImageUrl: ticket.publicUrl,
    });
  });

  it('usa el POST real y descarta el alta si la sesión cambia mientras viaja', async () => {
    granted.add('space:create');
    granted.add('schedule:manage');
    // Con el módulo real, el POST pasa por el cliente del portal.
    realCalls.createSpace = true;
    const gate = deferred<{ status: number; data?: unknown }>();
    const transport = installTransport(({ url }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: { user: { id: 'user-1' }, accessToken: 'tok-1' },
        };
      }
      if (url === '/auth/logout') return { status: 204 };
      if (url === '/establishments/est-1/spaces') return gate.promise;
      throw new Error(`Solicitud inesperada: ${url}`);
    });

    try {
      await login('ana@test.com', 'secreta');
      const { onSaved } = renderForm(null);
      fillNewSpace();
      fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

      await waitFor(() =>
        expect(
          transport.requests.some(
            (request) => request.url === '/establishments/est-1/spaces',
          ),
        ).toBe(true),
      );
      // Otra cuenta entra mientras el POST está en vuelo.
      await logout();
      await login('beto@test.com', 'secreta');
      gate.resolve({ status: 201, data: { ...space, id: 'space-new' } });

      expect(
        await screen.findByText(/La sesión cambió durante la solicitud/),
      ).toBeTruthy();
      // Ni foto, ni grilla, ni cierre: el alta no se adopta bajo otra sesión.
      expect(api.updateSpace).not.toHaveBeenCalled();
      expect(api.replaceOperatingHours).not.toHaveBeenCalled();
      expect(uploads.uploadSpaceImage).not.toHaveBeenCalled();
      expect(onSaved).not.toHaveBeenCalled();

      // El reintento reafirma la sesión del envío antes de escribir: una POST.
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy(),
      );
      expect(
        transport.requests.filter(
          (request) => request.url === '/establishments/est-1/spaces',
        ),
      ).toHaveLength(1);
    } finally {
      await logout();
      transport.restore();
    }
  });

  it('no adopta la cancha ni cierra el formulario si la sede cambió mientras se guardaba', async () => {
    granted.add('space:create');
    granted.add('schedule:manage');
    const gate = deferred<SpaceSummary>();
    api.createSpace.mockImplementation(() => gate.promise);
    const { onSaved, rerender } = renderForm(null, { probe: true });

    fillNewSpace();
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));
    await waitFor(() => expect(api.createSpace).toHaveBeenCalledTimes(1));

    rerender('est-2');
    gate.resolve({ ...space, id: 'space-new' });

    // Los pasos del envío siguen siendo de la sede que lo inició...
    await waitFor(() =>
      expect(api.replaceOperatingHours).toHaveBeenCalledWith(
        'est-1',
        'space-new',
        expect.any(Array),
      ),
    );
    await waitFor(() =>
      expect(probe.fetchSpaces.mock.calls.length).toBeGreaterThanOrEqual(2),
    );
    // ...pero esta vista ya es de otra sede: no se cierra como guardada ni se
    // PATCHea la cancha de la sede anterior bajo la nueva.
    expect(api.createSpace).toHaveBeenCalledTimes(1);
    expect(onSaved).not.toHaveBeenCalled();
    expect(api.updateSpace).not.toHaveBeenCalledWith(
      'est-2',
      expect.anything(),
      expect.anything(),
    );
  });

  it('ignora onSaved si la sesión vuelve a la misma cuenta mientras el PATCH viaja', async () => {
    granted.add('space:update');
    granted.add('schedule:manage');
    const transport = sessionTransport();
    const gate = deferred<SpaceSummary>();
    api.updateSpace.mockImplementation(() => gate.promise);

    try {
      await login('ana@test.com', 'secreta');
      const { onSaved } = renderForm(space);
      fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
        target: { value: 'Cancha Norte 2' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
      await waitFor(() => expect(api.updateSpace).toHaveBeenCalledTimes(1));

      // A → B → A: la cuenta final es la misma, la versión de sesión no.
      await logout();
      await login('beto@test.com', 'secreta');
      await logout();
      await login('ana@test.com', 'secreta');
      gate.resolve({ ...space, name: 'Cancha Norte 2' });

      expect(
        await screen.findByText(/La sesión cambió durante la operación/),
      ).toBeTruthy();
      expect(onSaved).not.toHaveBeenCalled();

      // La guardia local del formulario frena el reintento: ni un PATCH más.
      const patches = api.updateSpace.mock.calls.length;
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy(),
      );
      expect(api.updateSpace).toHaveBeenCalledTimes(patches);
    } finally {
      await logout();
      transport.restore();
    }
  });

  it('ignora onSaved si la sesión cambia durante la invalidación', async () => {
    granted.add('space:update');
    granted.add('schedule:manage');
    const transport = sessionTransport();
    // La reconsulta del listado queda en vuelo: el `await` de la invalidación
    // es el hueco donde puede entrar otra cuenta.
    const gate = deferred<void>();
    probe.fetchSpaces
      .mockResolvedValueOnce([])
      .mockImplementation(() => gate.promise.then(() => []));
    const availabilityKey = establishmentKeys.availability(
      'est-1',
      'space-1',
      '2026-12-05',
    );

    try {
      await login('ana@test.com', 'secreta');
      const { onSaved, client } = renderForm(space, { probe: true });
      client.setQueryData(availabilityKey, {
        date: '2026-12-05',
        timezone: 'America/Bogota',
        currency: 'COP',
        spaceId: 'space-1',
        slots: [],
      });

      fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
        target: { value: 'Cancha Norte 3' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
      await waitFor(() =>
        expect(probe.fetchSpaces.mock.calls.length).toBeGreaterThanOrEqual(2),
      );

      await logout();
      await login('beto@test.com', 'secreta');
      gate.resolve();
      await waitFor(() => expect(onSaved).not.toHaveBeenCalled());

      // La guardia posterior al `await` corta antes de tocar la disponibilidad
      // y antes de cerrar el formulario como guardado.
      expect(client.getQueryState(availabilityKey)?.isInvalidated).toBeFalsy();
      expect(onSaved).not.toHaveBeenCalled();
    } finally {
      await logout();
      transport.restore();
    }
  });

  it('no cierra el formulario si se desmontó antes de que llegue la respuesta', async () => {
    granted.add('space:create');
    granted.add('schedule:manage');
    const gate = deferred<SpaceSummary>();
    api.createSpace.mockImplementation(() => gate.promise);
    const { onSaved, unmount } = renderForm(null);

    fillNewSpace();
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));
    await waitFor(() => expect(api.createSpace).toHaveBeenCalledTimes(1));

    unmount();
    gate.resolve({ ...space, id: 'space-new' });

    await waitFor(() =>
      expect(api.replaceOperatingHours).toHaveBeenCalledTimes(1),
    );
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('invalida la disponibilidad de todas las fechas de la cancha guardada', async () => {
    granted.add('space:update');
    granted.add('schedule:manage');
    const { onSaved, client } = renderForm(space);
    const keys = ['2026-12-05', '2026-12-06'].map((date) =>
      establishmentKeys.availability('est-1', 'space-1', date),
    );
    keys.forEach((key, index) =>
      client.setQueryData(key, {
        date: ['2026-12-05', '2026-12-06'][index],
        timezone: 'America/Bogota',
        currency: 'COP',
        spaceId: 'space-1',
        slots: [],
      }),
    );

    fireEvent.change(screen.getByLabelText('Tarifa base por hora (COP)'), {
      target: { value: '50000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    // La tarifa cambia el precio de franja: ninguna fecha cacheada se queda
    // con la grilla anterior.
    keys.forEach((key) =>
      expect(client.getQueryState(key)?.isInvalidated).toBe(true),
    );
  });

  it('reusa la cancha del intento cuando el POST confirma con otra sede en pantalla', async () => {
    granted.add('space:create');
    granted.add('schedule:manage');
    granted.add('establishment:update');
    const gate = deferred<SpaceSummary>();
    api.createSpace.mockImplementation(() => gate.promise);
    // La foto falla después del alta: la cancha ya existe en la sede A.
    uploads.uploadSpaceImage
      .mockRejectedValueOnce(new Error('La foto no se pudo subir.'))
      .mockResolvedValue(ticket.publicUrl);
    const { onSaved, rerender } = renderForm(null, { probe: true });

    fillNewSpace();
    pickPhoto();
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));
    await waitFor(() => expect(api.createSpace).toHaveBeenCalledTimes(1));

    // El POST se confirma cuando la pantalla ya muestra la sede B.
    rerender('est-2');
    gate.resolve({ ...space, id: 'space-new' });

    expect(await screen.findByText('La foto no se pudo subir.')).toBeTruthy();
    // El listado que se refresca es el de la sede que creó la cancha, no el
    // de la sede que se está viendo.
    await waitFor(() =>
      expect(probe.fetchSpaces.mock.calls.length).toBeGreaterThanOrEqual(2),
    );

    // El reintento de ESTE envío reusa la cancha creada en A: un PATCH en su
    // sede, nunca un segundo POST ni un PATCH bajo la sede que se ve ahora.
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() =>
      expect(api.replaceOperatingHours).toHaveBeenCalledWith(
        'est-1',
        'space-new',
        expect.any(Array),
      ),
    );
    expect(api.createSpace).toHaveBeenCalledTimes(1);
    expect(api.updateSpace).toHaveBeenCalledWith(
      'est-1',
      'space-new',
      expect.objectContaining({ name: 'Cancha Sur' }),
    );
    expect(api.updateSpace).not.toHaveBeenCalledWith(
      'est-2',
      expect.anything(),
      expect.anything(),
    );
    // La vista de la sede B no adopta la cancha creada en A.
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('un alta nueva en otra sede no adopta la cancha del intento anterior', async () => {
    granted.add('space:create');
    granted.add('schedule:manage');
    granted.add('establishment:update');
    const gate = deferred<SpaceSummary>();
    api.createSpace.mockImplementation(() => gate.promise);
    uploads.uploadSpaceImage
      .mockRejectedValueOnce(new Error('La foto no se pudo subir.'))
      .mockResolvedValue(ticket.publicUrl);
    const { onSaved, rerender } = renderForm(null, { probe: true });

    fillNewSpace();
    pickPhoto();
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));
    await waitFor(() => expect(api.createSpace).toHaveBeenCalledTimes(1));

    rerender('est-2');
    gate.resolve({ ...space, id: 'space-new' });
    expect(await screen.findByText('La foto no se pudo subir.')).toBeTruthy();

    // Un envío nuevo (no el reintento) en la sede B crea la suya: la cancha
    // del intento anterior pertenece a otra sede y no se PATCHea aquí.
    api.createSpace.mockImplementation((_id: string, input: Partial<SpaceSummary>) =>
      Promise.resolve({ ...space, id: 'space-b', ...input }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(api.createSpace).toHaveBeenCalledTimes(2);
    expect(api.createSpace).toHaveBeenLastCalledWith(
      'est-2',
      expect.objectContaining({ name: 'Cancha Sur' }),
    );
    expect(api.updateSpace).not.toHaveBeenCalledWith(
      'est-1',
      expect.anything(),
      expect.anything(),
    );
  });

  it('sigue siendo un formulario vivo tras el montaje doble de StrictMode', async () => {
    granted.add('space:update');
    granted.add('schedule:manage');
    const { onSaved } = renderForm(space, { strict: true });

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
      target: { value: 'Cancha Norte 1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    // La limpieza simulada del primer montaje no deja la instancia cerrada:
    // la respuesta de este envío sí puede cerrar el formulario en pantalla.
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });
});
