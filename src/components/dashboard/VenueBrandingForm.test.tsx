/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  updateEstablishment: vi.fn(),
  uploadEstablishmentImage: vi.fn(),
}));

vi.mock('../../api/establishments', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../api/establishments')>();
  return { ...actual, updateEstablishment: api.updateEstablishment };
});

vi.mock('../../api/uploads', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/uploads')>();
  return { ...actual, uploadEstablishmentImage: api.uploadEstablishmentImage };
});

import { ApiError, login, logout } from '../../api/client';
import {
  establishmentKeys,
  type EstablishmentDetail,
} from '../../api/establishments';
import { installTransport } from '../../api/testTransport';
import { PREVIEW_USER } from '../../auth/routePreview';
import { VenueBrandingForm } from './VenueBrandingForm';

const detail = (overrides: Partial<EstablishmentDetail> = {}): EstablishmentDetail => ({
  id: 'est-1',
  name: 'Sede Norte',
  slug: 'sede-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  status: 'active',
  logoUrl: 'https://cdn.example.com/est-1/logo.png',
  bannerUrl: 'https://cdn.example.com/est-1/banner.png',
  primaryColor: '#082b55',
  secondaryColor: '#087cc1',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

function renderForm(options: {
  data?: EstablishmentDetail;
  canEdit?: boolean;
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const tree = () => (
    <QueryClientProvider client={queryClient}>
      <VenueBrandingForm
        establishmentId="est-1"
        detail={options.data ?? detail()}
        canEdit={options.canEdit ?? true}
      />
    </QueryClientProvider>
  );
  const view = render(tree());
  return {
    queryClient,
    invalidate,
    unmount: view.unmount,
  };
}

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  api.updateEstablishment.mockReset();
  api.uploadEstablishmentImage.mockReset();
  api.updateEstablishment.mockImplementation(async (_id, patch) => ({
    ...detail(),
    ...patch,
  }));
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
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:preview'),
    configurable: true,
  });
});

afterEach(async () => {
  await logout();
  transport.restore();
  cleanup();
  delete (URL as { createObjectURL?: unknown }).createObjectURL;
});

/** Cierra y vuelve a entrar con la misma cuenta: cambia la versión, no el id. */
async function reenterSameAccount() {
  await logout();
  await login('first@example.test', 'password');
}

describe('VenueBrandingForm', () => {
  it('muestra el logo, banner y colores actuales', () => {
    renderForm();

    expect(
      (screen.getByLabelText('Color primario') as HTMLInputElement).value,
    ).toBe('#082b55');
    expect(
      (screen.getByLabelText('Color secundario') as HTMLInputElement).value,
    ).toBe('#087cc1');
    expect(screen.getByAltText('Logo actual de la sede').getAttribute('src')).toBe(
      'https://cdn.example.com/est-1/logo.png',
    );
    expect(
      screen.getByAltText('Banner actual de la sede').getAttribute('src'),
    ).toBe('https://cdn.example.com/est-1/banner.png');
  });

  it('usa la marca por defecto cuando no hay logo ni banner', () => {
    renderForm({
      data: detail({ logoUrl: null, bannerUrl: null, primaryColor: null, secondaryColor: null }),
    });

    expect(screen.getAllByText('Marca por defecto')).toHaveLength(2);
    expect((screen.getByLabelText('Color primario') as HTMLInputElement).value).toBe('');
    expect(screen.queryByAltText('Logo actual de la sede')).toBeNull();
  });

  it('rechaza un color fuera del patrón sin llamar a la API', () => {
    renderForm();

    fireEvent.change(screen.getByLabelText('Color primario'), {
      target: { value: 'azul' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar identidad visual' }));

    expect(
      screen.getByText('Usa un color hexadecimal como #082b55 o #08c.'),
    ).toBeTruthy();
    expect(api.updateEstablishment).not.toHaveBeenCalled();
  });

  it('no envía nada cuando no hay cambios', () => {
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar identidad visual' }));

    expect(screen.getByText('No hay cambios para guardar.')).toBeTruthy();
    expect(api.updateEstablishment).not.toHaveBeenCalled();
  });

  it('guarda solo los campos cambiados y permite quitar el logo', async () => {
    const { invalidate } = renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Quitar logo' }));
    fireEvent.change(screen.getByLabelText('Color primario'), {
      target: { value: '#123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar identidad visual' }));

    await waitFor(() =>
      expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
        logoUrl: null,
        primaryColor: '#123456',
      }),
    );
    expect(await screen.findByText('Identidad visual actualizada.')).toBeTruthy();
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: establishmentKeys.detail('est-1'),
    });
  });

  it('sube el logo elegido y guarda la URL pública firmada', async () => {
    api.uploadEstablishmentImage.mockResolvedValue(
      'https://cdn.example.com/est-1/profile/new.png',
    );
    const { queryClient } = renderForm();
    const file = new File([new Uint8Array([1, 2, 3])], 'logo.png', {
      type: 'image/png',
    });

    fireEvent.change(screen.getByLabelText('Subir logo'), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar identidad visual' }));

    await waitFor(() =>
      expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
        logoUrl: 'https://cdn.example.com/est-1/profile/new.png',
      }),
    );
    expect(api.uploadEstablishmentImage).toHaveBeenCalledWith('est-1', file);
    queryClient.clear();
  });

  it('restablece la marca por defecto enviando null en todo el branding', async () => {
    renderForm();

    fireEvent.click(
      screen.getByRole('button', { name: 'Restablecer marca por defecto' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Guardar identidad visual' }));

    await waitFor(() =>
      expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
        logoUrl: null,
        bannerUrl: null,
        primaryColor: null,
        secondaryColor: null,
      }),
    );
    expect(screen.getAllByText('Marca por defecto')).toHaveLength(2);
  });

  it('quita el banner sin tocar el logo', async () => {
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Quitar banner' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar identidad visual' }));

    await waitFor(() =>
      expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
        bannerUrl: null,
      }),
    );
  });

  it('rechaza un archivo que no es imagen antes de firmar', () => {
    renderForm();

    fireEvent.change(screen.getByLabelText('Subir banner'), {
      target: {
        files: [new File(['hola'], 'notas.txt', { type: 'text/plain' })],
      },
    });

    expect(screen.getByText('Banner: Usa una imagen JPG, PNG o WebP.')).toBeTruthy();
    expect(api.uploadEstablishmentImage).not.toHaveBeenCalled();
  });

  it('muestra el error de la API y no confirma la identidad visual', async () => {
    api.updateEstablishment.mockRejectedValue(
      new ApiError(403, {
        status: 403,
        code: 'PERMISSION_DENIED',
        message: 'sin permiso',
      }),
    );
    renderForm();

    fireEvent.change(screen.getByLabelText('Color secundario'), {
      target: { value: '#abcdef' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar identidad visual' }));

    expect(
      await screen.findByText(
        'Tu rol no tiene permiso para esta acción. Si crees que es un error, pide que revisen tus permisos en la sede.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Identidad visual actualizada.')).toBeNull();
  });

  it('no guarda la marca si la sesión cambió mientras viajaba la imagen', async () => {
    let finishUpload!: (url: string) => void;
    api.uploadEstablishmentImage.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          finishUpload = resolve;
        }),
    );
    renderForm();
    const file = new File([new Uint8Array([1, 2, 3])], 'logo.png', {
      type: 'image/png',
    });

    fireEvent.change(screen.getByLabelText('Subir logo'), {
      target: { files: [file] },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar identidad visual' }),
    );
    await waitFor(() =>
      expect(api.uploadEstablishmentImage).toHaveBeenCalledTimes(1),
    );

    // Cerrar y volver a entrar con la misma cuenta cambia la versión de la
    // sesión: la URL pública no puede escribirse con esa identidad nueva.
    await reenterSameAccount();
    finishUpload('https://cdn.example.com/est-1/profile/new.png');

    expect(await screen.findByText(/Tu sesión expiró/)).toBeTruthy();
    expect(api.updateEstablishment).not.toHaveBeenCalled();
    expect(screen.queryByText('Identidad visual actualizada.')).toBeNull();
  });

  it('no guarda la marca si la sesión cambia con el formulario desmontado', async () => {
    let finishUpload!: (url: string) => void;
    api.uploadEstablishmentImage.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          finishUpload = resolve;
        }),
    );
    const { queryClient, unmount } = renderForm();
    const file = new File([new Uint8Array([1, 2, 3])], 'logo.png', {
      type: 'image/png',
    });

    fireEvent.change(screen.getByLabelText('Subir logo'), {
      target: { files: [file] },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Guardar identidad visual' }),
    );
    await waitFor(() =>
      expect(api.uploadEstablishmentImage).toHaveBeenCalledTimes(1),
    );

    // El formulario ya no está en pantalla, pero la mutación sigue en vuelo.
    unmount();
    await reenterSameAccount();
    finishUpload('https://cdn.example.com/est-1/profile/new.png');

    // Sin el formulario, la única prueba de que la aserción negativa no es
    // prematura es esperar a que QueryClient dé la mutación por terminada.
    await waitFor(() => {
      const mutations = queryClient.getMutationCache().getAll();
      expect(mutations.length).toBeGreaterThan(0);
      expect(mutations.every((entry) => entry.state.status !== 'pending')).toBe(
        true,
      );
    });
    expect(api.updateEstablishment).not.toHaveBeenCalled();
  });

  it('sin permiso muestra el aviso y no ofrece guardar ni quitar', () => {
    renderForm({ canEdit: false });

    expect(
      screen.getByText(/no tiene permiso para editar la identidad visual/i),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Guardar identidad visual' }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: 'Quitar logo' })).toBeNull();
    expect(screen.queryByLabelText('Subir logo')).toBeNull();
  });
});
