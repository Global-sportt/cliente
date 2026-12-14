/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, login, logout } from '../../api/client';
import {
  establishmentKeys,
  type EstablishmentDetail,
} from '../../api/establishments';
import { installTransport } from '../../api/testTransport';
import { PREVIEW_USER } from '../../auth/routePreview';
import { VenueProfileForm } from './VenueProfileForm';

const api = vi.hoisted(() => ({
  updateEstablishment: vi.fn(),
  rotateTransferKey: vi.fn(),
}));

vi.mock('../../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/establishments')>();
  return {
    ...actual,
    updateEstablishment: api.updateEstablishment,
    rotateTransferKey: api.rotateTransferKey,
  };
});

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

type FormProps = Partial<Parameters<typeof VenueProfileForm>[0]>;

function renderForm(props: FormProps = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const baseProps = {
    establishmentId: 'est-1',
    canEditProfile: true,
    canEditTransferKey: false,
    ...props,
  };
  const tree = (data: EstablishmentDetail) => (
    <QueryClientProvider client={client}>
      <VenueProfileForm {...baseProps} detail={data} />
    </QueryClientProvider>
  );
  const view = render(tree(props.detail ?? detail()));
  return {
    client,
    invalidate,
    rerenderWith: (data: EstablishmentDetail) => view.rerender(tree(data)),
  };
}

function field(label: string): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement;
}

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  api.updateEstablishment.mockReset();
  api.rotateTransferKey.mockReset();
  api.updateEstablishment.mockResolvedValue(detail());
  api.rotateTransferKey.mockResolvedValue(detail());
  transport = installTransport(({ url }) => {
    if (url === '/auth/login') {
      return {
        status: 200,
        data: { user: { ...PREVIEW_USER, id: 'first-user' }, accessToken: 'tok' },
      };
    }
    if (url === '/auth/logout') return { status: 204 };
    throw new Error(`Solicitud inesperada: ${url}`);
  });
});

afterEach(async () => {
  await logout();
  transport.restore();
  cleanup();
});

/** Cierra y vuelve a entrar con la misma cuenta: cambia la versión, no el id. */
async function reenterSameAccount() {
  await logout();
  await login('first@example.test', 'password');
}

describe('editor de datos de la sede', () => {
  it('envía solo el campo que cambió y no reescribe el resto del perfil', async () => {
    renderForm();

    expect(field('Dirección').value).toBe('Calle 1');
    fireEvent.change(field('Dirección'), { target: { value: 'Calle 99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    expect(api.updateEstablishment).toHaveBeenCalledTimes(1);
    expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
      address: 'Calle 99',
    });
    expect(api.rotateTransferKey).not.toHaveBeenCalled();
  });

  it('al editar la dirección no revierte la ciudad que llegó en un refetch', async () => {
    const { rerenderWith } = renderForm();

    // Otra pestaña cambió la ciudad: el detalle se refresca con Bogotá.
    rerenderWith(detail({ city: 'Bogotá' }));
    await waitFor(() => expect(field('Ciudad').value).toBe('Bogotá'));

    fireEvent.change(field('Dirección'), {
      target: { value: 'Calle 99' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    // Solo viaja la dirección: la ciudad del refetch no se pisa con la base
    // anterior del formulario.
    expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
      address: 'Calle 99',
    });
  });

  it('valida dirección, ciudad y teléfono antes de llamar al API', () => {
    renderForm();

    fireEvent.change(field('Dirección'), { target: { value: '   ' } });
    fireEvent.change(field('Ciudad'), { target: { value: '' } });
    fireEvent.change(field('Teléfono de contacto'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(screen.getByText('La dirección es obligatoria.')).toBeTruthy();
    expect(screen.getByText('La ciudad es obligatoria.')).toBeTruthy();
    expect(
      screen.getByText('El teléfono de contacto es obligatorio.'),
    ).toBeTruthy();
    expect(api.updateEstablishment).not.toHaveBeenCalled();
  });

  it('sin permiso de llave no la muestra ni la envía', () => {
    renderForm();

    expect(screen.queryByLabelText('Llave de transferencia')).toBeNull();
    expect(screen.getByText(/solo la edita un dueño con permiso/)).toBeTruthy();
    expect(screen.queryByDisplayValue('llave-secreta')).toBeNull();
  });

  it('rota la llave por el endpoint propio sin tocar los datos de contacto', async () => {
    renderForm({ canEditTransferKey: true });

    expect(field('Llave de transferencia').value).toBe('llave-secreta');
    fireEvent.change(field('Llave de transferencia'), {
      target: { value: 'llave-nueva' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    expect(api.rotateTransferKey).toHaveBeenCalledWith('est-1', 'llave-nueva');
    expect(api.updateEstablishment).not.toHaveBeenCalled();
  });

  it('rota la llave con permiso propio aunque no pueda editar el perfil', async () => {
    renderForm({ canEditProfile: false, canEditTransferKey: true });

    expect(field('Dirección').disabled).toBe(true);
    fireEvent.change(field('Llave de transferencia'), {
      target: { value: 'llave-nueva' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    expect(api.rotateTransferKey).toHaveBeenCalledWith('est-1', 'llave-nueva');
    expect(api.updateEstablishment).not.toHaveBeenCalled();
  });

  it('rechaza una llave demasiado corta y limpia con el campo vacío', async () => {
    renderForm({ canEditTransferKey: true });

    fireEvent.change(field('Llave de transferencia'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(
      screen.getByText('La llave debe tener entre 4 y 120 caracteres.'),
    ).toBeTruthy();
    expect(api.rotateTransferKey).not.toHaveBeenCalled();

    fireEvent.change(field('Llave de transferencia'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    expect(api.rotateTransferKey).toHaveBeenCalledWith('est-1', null);
  });

  it('no llama al API cuando no hay cambios', () => {
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(screen.getByText('No hay cambios para guardar.')).toBeTruthy();
    expect(api.updateEstablishment).not.toHaveBeenCalled();
    expect(api.rotateTransferKey).not.toHaveBeenCalled();
  });

  it('refresca el detalle cuando la llave falla después de guardar el contacto', async () => {
    const { invalidate } = renderForm({ canEditTransferKey: true });
    api.rotateTransferKey.mockRejectedValue(
      new ApiError(500, {
        status: 500,
        code: 'INTERNAL',
        message: 'No pudimos rotar la llave.',
      }),
    );

    fireEvent.change(field('Dirección'), { target: { value: 'Calle 99' } });
    fireEvent.change(field('Llave de transferencia'), {
      target: { value: 'llave-nueva' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(await screen.findByText('No pudimos rotar la llave.')).toBeTruthy();
    expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
      address: 'Calle 99',
    });
    // El contacto ya quedó guardado: el detalle se refresca para que el
    // reintento de la llave no vuelva a enviar esos campos.
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: establishmentKeys.detail('est-1'),
      }),
    );
  });

  it('deshabilita todos los campos editables, incluida la llave, mientras guarda', async () => {
    renderForm({ canEditTransferKey: true });
    let finishPatch!: (value: EstablishmentDetail) => void;
    api.updateEstablishment.mockImplementation(
      () =>
        new Promise<EstablishmentDetail>((resolve) => {
          finishPatch = resolve;
        }),
    );

    fireEvent.change(field('Dirección'), { target: { value: 'Calle 99' } });
    fireEvent.change(field('Llave de transferencia'), {
      target: { value: 'llave-nueva' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    await waitFor(() =>
      expect(api.updateEstablishment).toHaveBeenCalledTimes(1),
    );

    // Mientras la mutación está en vuelo no se puede editar nada: ni el
    // contacto ni la llave, para que el cuerpo enviado no quede a medias.
    expect(field('Dirección').disabled).toBe(true);
    expect(field('Ciudad').disabled).toBe(true);
    expect(field('Teléfono de contacto').disabled).toBe(true);
    expect(field('Llave de transferencia').disabled).toBe(true);

    finishPatch(detail({ address: 'Calle 99' }));
    await waitFor(() => expect(field('Dirección').disabled).toBe(false));
    expect(field('Llave de transferencia').disabled).toBe(false);
  });

  it('no encadena el PUT de la llave si la sesión cambió tras el PATCH', async () => {
    renderForm({ canEditTransferKey: true });
    // La operación empieza con una sesión real: el cambio de versión se prueba
    // con la misma cuenta, no entre anónimo y autenticado.
    await login('first@example.test', 'password');
    let finishPatch!: (value: EstablishmentDetail) => void;
    api.updateEstablishment.mockImplementation(
      () =>
        new Promise<EstablishmentDetail>((resolve) => {
          finishPatch = resolve;
        }),
    );

    fireEvent.change(field('Dirección'), { target: { value: 'Calle 99' } });
    fireEvent.change(field('Llave de transferencia'), {
      target: { value: 'llave-nueva' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    await waitFor(() =>
      expect(api.updateEstablishment).toHaveBeenCalledTimes(1),
    );

    // Cerrar y volver a entrar con la misma cuenta invalida el paso tardío.
    await reenterSameAccount();
    finishPatch(detail({ address: 'Calle 99' }));

    expect(await screen.findByText(/Tu sesión expiró/)).toBeTruthy();
    expect(api.rotateTransferKey).not.toHaveBeenCalled();
  });

  it('no rota la llave tras un 401 tardío del PATCH en otra sesión', async () => {
    renderForm({ canEditTransferKey: true });
    // Igual que el caso anterior: first-user abre sesión antes del PATCH y
    // vuelve a entrar como la misma cuenta para mover solo la versión.
    await login('first@example.test', 'password');
    let rejectPatch!: (error: unknown) => void;
    api.updateEstablishment.mockImplementation(
      () =>
        new Promise<EstablishmentDetail>((_resolve, reject) => {
          rejectPatch = reject;
        }),
    );

    fireEvent.change(field('Dirección'), { target: { value: 'Calle 99' } });
    fireEvent.change(field('Llave de transferencia'), {
      target: { value: 'llave-nueva' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    await waitFor(() =>
      expect(api.updateEstablishment).toHaveBeenCalledTimes(1),
    );

    await reenterSameAccount();
    rejectPatch(
      new ApiError(401, {
        status: 401,
        code: 'SESSION_CHANGED',
        message: 'La sesión cambió durante la solicitud.',
      }),
    );

    expect(await screen.findByText(/Tu sesión expiró/)).toBeTruthy();
    expect(api.rotateTransferKey).not.toHaveBeenCalled();
  });
});
