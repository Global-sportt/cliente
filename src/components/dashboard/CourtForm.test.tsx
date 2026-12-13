/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpaceSummary } from '../../api/establishments';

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

vi.mock('../../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/establishments')>();
  return {
    ...actual,
    createSpace: api.createSpace,
    updateSpace: api.updateSpace,
    replaceOperatingHours: api.replaceOperatingHours,
  };
});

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

function renderForm(target: SpaceSummary | null = null) {
  const onSaved = vi.fn();
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CourtForm
        establishmentId="est-1"
        currency="COP"
        space={target}
        onClose={onClose}
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  );
  return { onSaved, onClose };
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
