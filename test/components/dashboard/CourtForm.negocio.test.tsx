/** @vitest-environment jsdom */
import {
  spaceFixture,
  mockEstablishmentId,
  mockId,
  mockUploadSpaceImageResponse,
  makeLongInput,
  makeLongInput2,
  makeNombreDeLaCanchaInput,
  makeDeporteInput,
  makeDuracionDeLaFranjaInput,
  makeBufferEntreFranjasInput,
  makeTarifaBasePorHoraInput,
  makeTarifaBasePorHoraInput2,
  makeFotoDeLaCanchaInput,
  makeSpaceFixture,
  makeFotoDeLaCanchaInput2,
  makeSpaceFixture2,
  makeUint8Array,
  makeFile,
  makeValidationErrorError,
  makeSpaceFixture3,
  makeNombreDeLaCanchaInput2,
  makeAperturaMartesInput,
  makeNombreDeLaCanchaInput3,
  mockTree,
  exactTariffs,
} from './mocks/CourtForm.negocio.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpaceSummary } from '../../../src/api/establishments';
import { ApiError } from '../../../src/api/client';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const granted = vi.hoisted(() => new Set<string>());

vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) => granted.has(code),
    permissions: {},
    membershipStatus: initialStateData.membershipStatus,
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

vi.mock('../../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/establishments')>();
  return {
    ...actual,
    createSpace: api.createSpace,
    updateSpace: api.updateSpace,
    replaceOperatingHours: api.replaceOperatingHours,
  };
});

const uploads = vi.hoisted(() => ({ uploadSpaceImage: vi.fn() }));

vi.mock('../../../src/api/uploads', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/uploads')>();
  return { ...actual, uploadSpaceImage: uploads.uploadSpaceImage };
});

import { CourtForm } from '../../../src/components/dashboard/CourtForm';

afterEach(cleanup);

function renderForm(target: SpaceSummary | null = null, currency = 'COP') {
  const onSaved = vi.fn();
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (nextCurrency: string) => (
    <QueryClientProvider client={client}>
      <CourtForm
        establishmentId={mockEstablishmentId}
        currency={nextCurrency}
        space={target}
        onClose={onClose}
        onSaved={onSaved}
      />
    </QueryClientProvider>
  );
  const utils = render(tree(currency));
  return {
    onSaved,
    onClose,
    rerenderWithCurrency: (nextCurrency: string) => utils.rerender(tree(nextCurrency)),
  };
}

function grantAll() {
  granted.add('space:create');
  granted.add('space:update');
  granted.add('schedule:manage');
  granted.add('establishment:update');
}

beforeEach(() => {
  vi.clearAllMocks();
  granted.clear();
  api.createSpace.mockImplementation((_id: string, input: Partial<SpaceSummary>) =>
    Promise.resolve({ ...spaceFixture(), id: mockId, ...input }),
  );
  api.updateSpace.mockImplementation(
    (_id: string, spaceId: string, patch: Partial<SpaceSummary>) =>
      Promise.resolve({ ...spaceFixture(), ...patch, id: spaceId }),
  );
  api.replaceOperatingHours.mockResolvedValue([]);
  uploads.uploadSpaceImage.mockResolvedValue(mockUploadSpaceImageResponse);
});

describe('CourtForm · validación de los datos de la cancha', () => {
  it('exige nombre y deporte antes de llamar a la API', () => {
    grantAll();
    renderForm(null);

    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    expect(screen.getByText('El nombre de la cancha es obligatorio.')).toBeTruthy();
    expect(screen.getByText('El deporte es obligatorio.')).toBeTruthy();
    expect(api.createSpace).not.toHaveBeenCalled();
  });

  it('rechaza nombre y deporte por encima del máximo de la API', () => {
    grantAll();
    renderForm(null);

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
      target: { value: makeLongInput() },
    });
    fireEvent.change(screen.getByLabelText('Deporte'), {
      target: { value: makeLongInput2() },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    expect(screen.getByText('El nombre no puede superar 80 caracteres.')).toBeTruthy();
    expect(screen.getByText('El deporte no puede superar 40 caracteres.')).toBeTruthy();
    expect(api.createSpace).not.toHaveBeenCalled();
  });

  it('exige franjas enteras dentro de rango', () => {
    grantAll();
    renderForm(null);

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput());
    fireEvent.change(screen.getByLabelText('Deporte'), makeDeporteInput());
    fireEvent.change(screen.getByLabelText('Duración de la franja (min)'), makeDuracionDeLaFranjaInput());
    fireEvent.change(screen.getByLabelText('Buffer entre franjas (min)'), makeBufferEntreFranjasInput());
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    expect(screen.getByText('Debe ser un entero entre 15 y 240 minutos.')).toBeTruthy();
    expect(screen.getByText('Debe ser un entero entre 0 y 120 minutos.')).toBeTruthy();
    expect(api.createSpace).not.toHaveBeenCalled();
  });

  it('conserva el precio COP en pesos enteros', async () => {
    grantAll();
    renderForm(null);

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput());
    fireEvent.change(screen.getByLabelText('Deporte'), makeDeporteInput());
    fireEvent.change(screen.getByLabelText('Tarifa base por hora (COP)'), makeTarifaBasePorHoraInput());
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(api.createSpace).toHaveBeenCalledTimes(1));
    expect(api.createSpace.mock.calls[0][1]).toMatchObject({
      name: 'Cancha Sur',
      basePriceMinor: 45000,
    });
  });

  it('rechaza un precio COP con decimales o en cero', () => {
    grantAll();
    renderForm(null);

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput());
    fireEvent.change(screen.getByLabelText('Deporte'), makeDeporteInput());
    fireEvent.change(screen.getByLabelText('Tarifa base por hora (COP)'), makeTarifaBasePorHoraInput2());
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    expect(
      screen.getByText('Ingresa un monto mayor que cero, en pesos enteros.'),
    ).toBeTruthy();
    expect(api.createSpace).not.toHaveBeenCalled();
  });

  it('describe como unidades enteras las monedas sin decimales distintas de COP', () => {
    grantAll();
    renderForm(null, 'JPY');

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput());
    fireEvent.change(screen.getByLabelText('Deporte'), makeDeporteInput());
    fireEvent.change(screen.getByLabelText('Tarifa base por hora (JPY)'), {
      target: { value: '10.5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    expect(
      screen.getByText('Ingresa un monto mayor que cero, en unidades enteras.'),
    ).toBeTruthy();
    expect(api.createSpace).not.toHaveBeenCalled();
  });

  it('reintenta el alta con la moneda original aunque la sede muestre otra', async () => {
    grantAll();
    api.replaceOperatingHours.mockRejectedValueOnce(new Error('La grilla no se pudo guardar.'));
    const { rerenderWithCurrency } = renderForm(null, 'COP');

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput());
    fireEvent.change(screen.getByLabelText('Deporte'), makeDeporteInput());
    fireEvent.change(screen.getByLabelText('Tarifa base por hora (COP)'), makeTarifaBasePorHoraInput());
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(api.createSpace).toHaveBeenCalledTimes(1));
    expect(api.createSpace.mock.calls[0][1]).toMatchObject({ basePriceMinor: 45000 });
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy();

    rerenderWithCurrency('USD');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(api.updateSpace).toHaveBeenCalledTimes(1));
    expect(api.updateSpace).toHaveBeenCalledWith(
      'est-1',
      mockId,
      expect.objectContaining({ basePriceMinor: 45000 }),
    );
  });

  it('rechaza una foto que no es http(s) ni ruta absoluta', async () => {
    grantAll();
    const { onSaved } = renderForm(spaceFixture());

    fireEvent.change(screen.getByLabelText('Foto de la cancha'), makeFotoDeLaCanchaInput());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(
      await screen.findByText('Usa una URL http(s) o una ruta que empiece con /.'),
    ).toBeTruthy();
    expect(api.updateSpace).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe('CourtForm · grilla y foto de una cancha existente', () => {
  it('quita la foto al vaciar la URL sin reemplazar la grilla intacta', async () => {
    grantAll();
    const { onSaved } = renderForm(
      spaceFixture(makeSpaceFixture()),
    );

    fireEvent.change(screen.getByLabelText('Foto de la cancha'), makeFotoDeLaCanchaInput2());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(api.updateSpace).toHaveBeenCalledWith('est-1', 'space-1', {
      presentationImageUrl: null,
    });
    // La grilla no cambió: no se vuelve a escribir en la API.
    expect(api.replaceOperatingHours).not.toHaveBeenCalled();
  });

  it('mantiene el precio actual cuando la cancha no declara tarifa', async () => {
    grantAll();
    const { onSaved } = renderForm(spaceFixture(makeSpaceFixture2()));

    expect((screen.getByLabelText('Tarifa base por hora (COP)') as HTMLInputElement).value).toBe(
      '',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const patch = api.updateSpace.mock.calls[0][2] as Record<string, unknown>;
    expect(patch.basePriceMinor).toBeUndefined();
  });

  it('sube la foto elegida en una cancha nueva con un PATCH inmediato', async () => {
    grantAll();
    const { onSaved } = renderForm(null);

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput());
    fireEvent.change(screen.getByLabelText('Deporte'), makeDeporteInput());
    const file = new File([new Uint8Array(makeUint8Array())], 'cancha.png', makeFile());
    fireEvent.change(screen.getByLabelText('Subir foto de la cancha'), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(uploads.uploadSpaceImage).toHaveBeenCalledWith('est-1', 'space-new', file);
    expect(api.updateSpace).toHaveBeenCalledWith('est-1', 'space-new', {
      presentationImageUrl: 'https://cdn.example.com/nueva.png',
    });
  });

  it('reutiliza la cancha ya creada al reintentar tras fallar la grilla', async () => {
    grantAll();
    api.replaceOperatingHours
      .mockRejectedValueOnce(new Error('La grilla no se pudo guardar.'))
      .mockResolvedValue([]);
    const { onSaved } = renderForm(null);

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput());
    fireEvent.change(screen.getByLabelText('Deporte'), makeDeporteInput());
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    // El reintento no duplica la cancha: solo repite la grilla.
    expect(api.createSpace).toHaveBeenCalledTimes(1);
    expect(api.replaceOperatingHours).toHaveBeenCalledTimes(2);
  });

  it('marca los campos que rechaza la API y deja reintentar', async () => {
    grantAll();
    api.updateSpace.mockRejectedValue(
      new ApiError(422, makeValidationErrorError()),
    );
    renderForm(spaceFixture());

    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    // Solo los campos que la API conoce se marcan: nombre y foto de la cancha.
    await waitFor(() => expect(screen.getAllByText('Revisa este campo.')).toHaveLength(2));
    expect(document.querySelector('#space-image-error')?.textContent).toBe(
      'Revisa este campo.',
    );
    expect(screen.getByText('Revisa los datos de la cancha.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });

  it('crea la cancha sin tocar la grilla cuando falta schedule:manage', async () => {
    granted.add('space:create');
    const { onSaved } = renderForm(null);

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput());
    fireEvent.change(screen.getByLabelText('Deporte'), makeDeporteInput());
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(api.createSpace).toHaveBeenCalledTimes(1);
    expect(api.replaceOperatingHours).not.toHaveBeenCalled();
  });

  it('conserva las ventanas que el dueño no editó al guardar otro campo', async () => {
    grantAll();
    const { onSaved } = renderForm(
      spaceFixture(makeSpaceFixture3()),
    );

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput2());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    // La grilla visible (la primera ventana) no cambió: no se reescribe y las
    // dos ventanas del lunes siguen intactas.
    expect(api.replaceOperatingHours).not.toHaveBeenCalled();
  });

  it('editar un día conserva las ventanas adicionales de los demás', async () => {
    grantAll();
    const { onSaved } = renderForm(
      spaceFixture(makeSpaceFixture3()),
    );

    fireEvent.change(screen.getByLabelText('Apertura martes'), makeAperturaMartesInput());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(api.replaceOperatingHours).toHaveBeenCalledWith('est-1', 'space-1', [
      { dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 720 },
      { dayOfWeek: 1, opensAtMinutes: 840, closesAtMinutes: 1200 },
      { dayOfWeek: 2, opensAtMinutes: 540, closesAtMinutes: 1320 },
    ]);
  });

  it('guarda las correcciones del formulario tras un alta parcial', async () => {
    grantAll();
    api.replaceOperatingHours
      .mockRejectedValueOnce(new Error('La grilla no se pudo guardar.'))
      .mockResolvedValue([]);
    const { onSaved } = renderForm(null);

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput());
    fireEvent.change(screen.getByLabelText('Deporte'), makeDeporteInput());
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await screen.findByRole('button', { name: 'Reintentar' });
    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput3());
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    // La cancha ya existía: la corrección se guarda con PATCH, no se duplica.
    expect(api.createSpace).toHaveBeenCalledTimes(1);
    expect(api.updateSpace).toHaveBeenCalledWith(
      'est-1',
      'space-new',
      expect.objectContaining({ name: 'Cancha Sur corregida' }),
    );
  });

  it('no reutiliza la cancha a medio crear al cambiar de sede', async () => {
    grantAll();
    api.replaceOperatingHours
      .mockRejectedValueOnce(new Error('La grilla no se pudo guardar.'))
      .mockResolvedValue([]);
    const onSaved = vi.fn();
    const onClose = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const tree = (establishmentId: string) => (
      <QueryClientProvider client={client}>
        <CourtForm
          establishmentId={establishmentId}
          currency="COP"
          space={null}
          onClose={onClose}
          onSaved={onSaved}
        />
      </QueryClientProvider>
    );
    const view = render(tree(mockEstablishmentId));

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput());
    fireEvent.change(screen.getByLabelText('Deporte'), makeDeporteInput());
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));
    await screen.findByRole('button', { name: 'Reintentar' });

    view.rerender(tree(mockTree));
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(api.createSpace).toHaveBeenCalledTimes(2);
    expect(api.createSpace).toHaveBeenLastCalledWith(
      'est-2',
      expect.objectContaining({ name: 'Cancha Sur' }),
    );
    expect(api.updateSpace).not.toHaveBeenCalledWith(
      'est-2',
      'space-new',
      expect.anything(),
    );
  });
});

describe('tarifas exactas al editar', () => {
  it.each(exactTariffs)('conserva el entero máximo seguro de $currency', async ({ currency, minor, text }) => {
    grantAll();
    const space = { ...spaceFixture(), basePriceMinor: minor };
    renderForm(space, currency);
    expect((screen.getByLabelText(`Tarifa base por hora (${currency})`) as HTMLInputElement).value).toBe(text);
    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), makeNombreDeLaCanchaInput2());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(api.updateSpace).toHaveBeenCalledWith(mockEstablishmentId, space.id,
      expect.objectContaining({ basePriceMinor: Number(minor) })));
  });
});
