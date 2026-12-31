/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BANNER_URL,
  audiencePreview,
  bannerFile,
  cities,
  createdCampaign,
  draftCampaign,
  invalidBannerFile,
  sendResult,
  sentCampaign,
  uploadedBannerUrl,
} from './mocks/MarketingPage.mock';

const master = vi.hoisted(() => ({
  isMaster: true,
  checking: false,
  users: [],
  error: null as unknown,
  denied: false,
}));
const api = vi.hoisted(() => ({
  fetchMarketingCampaigns: vi.fn(),
  createMarketingCampaign: vi.fn(),
  updateMarketingCampaign: vi.fn(),
  sendMarketingCampaign: vi.fn(),
  previewMarketingAudience: vi.fn(),
  uploadMarketingBanner: vi.fn(),
  fetchResidenceCities: vi.fn(),
}));

vi.mock('../../../src/dashboard/useMasterAccess', () => ({
  useMasterAccess: () => master,
}));
vi.mock('../../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/client')>();
  return { ...actual, fetchResidenceCities: api.fetchResidenceCities };
});
vi.mock('../../../src/api/marketing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/marketing')>();
  return {
    ...actual,
    fetchMarketingCampaigns: api.fetchMarketingCampaigns,
    createMarketingCampaign: api.createMarketingCampaign,
    updateMarketingCampaign: api.updateMarketingCampaign,
    sendMarketingCampaign: api.sendMarketingCampaign,
    previewMarketingAudience: api.previewMarketingAudience,
  };
});
vi.mock('../../../src/api/uploads', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/uploads')>();
  return { ...actual, uploadMarketingBanner: api.uploadMarketingBanner };
});

import { ApiError } from '../../../src/api/client';
import { marketingKeys } from '../../../src/api/marketing';
import { MarketingPage } from '../../../src/pages/dashboard/MarketingPage';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const secondDraft = {
  ...draftCampaign,
  id: '44444444-4444-4444-8444-444444444444',
  title: 'Segundo borrador',
  message: 'Mensaje del segundo borrador de prueba.',
  bannerUrl: 'https://cdn.example.test/marketing/banners/segundo.jpg',
};

let activeQueryClient: QueryClient;

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  activeQueryClient = client;
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/panel/admin/marketing']}>
        <MarketingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Monta la vista y espera a que la consulta de campañas habilite el formulario. */
async function renderReady() {
  renderPage();
  await waitFor(() =>
    expect(
      (screen.getByRole('button', { name: 'Crear campaña' }) as HTMLButtonElement).disabled,
    ).toBe(false),
  );
}

describe('MarketingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    master.isMaster = true;
    master.checking = false;
    master.error = null;
    master.denied = false;
    api.fetchMarketingCampaigns.mockResolvedValue([draftCampaign, sentCampaign]);
    api.createMarketingCampaign.mockResolvedValue(createdCampaign);
    api.updateMarketingCampaign.mockResolvedValue({
      ...draftCampaign,
      title: 'Torneo actualizado',
    });
    api.sendMarketingCampaign.mockResolvedValue(sendResult);
    api.previewMarketingAudience.mockResolvedValue(audiencePreview);
    api.fetchResidenceCities.mockResolvedValue(cities);
    api.uploadMarketingBanner.mockResolvedValue(uploadedBannerUrl);
    URL.createObjectURL = vi.fn(() => 'blob:banner-preview');
    URL.revokeObjectURL = vi.fn();
  });

  it('niega la vista a quien no es maestro', () => {
    master.isMaster = false;
    master.denied = true;
    renderPage();

    expect(screen.getByText('Tu cuenta no tiene permiso de maestro.')).toBeTruthy();
  });

  it('lista las campañas con su estado y solo deja editar o enviar borradores', async () => {
    await renderReady();

    await screen.findByText('Torneo de fin de semana');
    expect(screen.getByText('Vacaciones de mitad de año')).toBeTruthy();
    expect(screen.getByText('Borrador')).toBeTruthy();
    expect(screen.getByText('Enviada')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Editar' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Enviar por WhatsApp' })).toHaveLength(1);
  });

  it('exige banner antes de crear la campaña', async () => {
    await renderReady();

    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Nueva temporada' },
    });
    fireEvent.change(screen.getByLabelText('Mensaje'), {
      target: { value: 'Reserva tu cancha con descuento esta semana.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear campaña' }));

    expect(await screen.findByText('Sube el banner de la campaña.')).toBeTruthy();
    expect(api.createMarketingCampaign).not.toHaveBeenCalled();
  });

  it('rechaza un banner que no es imagen', async () => {
    await renderReady();

    fireEvent.change(screen.getByLabelText('Subir banner'), {
      target: { files: [invalidBannerFile()] },
    });

    expect(await screen.findByText('Usa una imagen JPG o PNG.')).toBeTruthy();
    expect(api.uploadMarketingBanner).not.toHaveBeenCalled();
  });

  it('sube el banner y crea el borrador con el título y el mensaje', async () => {
    await renderReady();

    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: ' Nueva temporada ' },
    });
    fireEvent.change(screen.getByLabelText('Mensaje'), {
      target: { value: ' Reserva tu cancha con descuento esta semana. ' },
    });
    fireEvent.change(screen.getByLabelText('Subir banner'), {
      target: { files: [bannerFile()] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear campaña' }));

    await waitFor(() => expect(api.createMarketingCampaign).toHaveBeenCalledTimes(1));
    expect(api.uploadMarketingBanner).toHaveBeenCalledTimes(1);
    expect(api.createMarketingCampaign.mock.calls[0][0]).toEqual({
      title: 'Nueva temporada',
      message: 'Reserva tu cancha con descuento esta semana.',
      bannerUrl: uploadedBannerUrl,
      audience: { cityCode: null, minAge: null, maxAge: null },
    });
    expect(
      await screen.findByText('Campaña «Nueva temporada» guardada como borrador.'),
    ).toBeTruthy();
  });

  it('edita el borrador seleccionado sin volver a subir el banner', async () => {
    await renderReady();

    await screen.findByText('Torneo de fin de semana');
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe(
      draftCampaign.title,
    );
    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Torneo actualizado' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(api.updateMarketingCampaign).toHaveBeenCalledTimes(1));
    expect(api.updateMarketingCampaign.mock.calls[0]).toEqual([
      draftCampaign.id,
      {
        title: 'Torneo actualizado',
        message: draftCampaign.message,
        bannerUrl: BANNER_URL,
        audience: { cityCode: null, minAge: null, maxAge: null },
      },
    ]);
    expect(api.uploadMarketingBanner).not.toHaveBeenCalled();
  });

  it('envía la campaña tras confirmar y muestra el resultado', async () => {
    await renderReady();

    await screen.findByText('Torneo de fin de semana');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/Un envío no se puede repetir/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));

    await waitFor(() => expect(api.sendMarketingCampaign).toHaveBeenCalledTimes(1));
    expect(api.sendMarketingCampaign.mock.calls[0][0]).toBe(draftCampaign.id);
    expect(
      await screen.findByText('Enviada a 2 de 2 clientes · 1 omitidos.'),
    ).toBeTruthy();
  });

  it('muestra cuántos clientes recibirían la campaña con la audiencia elegida', async () => {
    await renderReady();

    expect(
      await screen.findByText('Se enviará a 5 clientes · 1 omitidos.'),
    ).toBeTruthy();
    expect(api.previewMarketingAudience.mock.calls[0][0]).toEqual({
      cityCode: null,
      minAge: null,
      maxAge: null,
    });
  });

  it('crea la campaña con la audiencia de ciudad y rango de edad', async () => {
    await renderReady();

    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Nueva temporada' },
    });
    fireEvent.change(screen.getByLabelText('Mensaje'), {
      target: { value: 'Reserva tu cancha con descuento esta semana.' },
    });
    fireEvent.change(screen.getByLabelText('Subir banner'), {
      target: { files: [bannerFile()] },
    });
    const cityInput = screen.getByLabelText('Ciudad (opcional)');
    await waitFor(() =>
      expect((cityInput as HTMLInputElement).placeholder).toBe('Buscar ciudad'),
    );
    fireEvent.click(cityInput);
    fireEvent.click(await screen.findByRole('option', { name: /Medellín/ }));
    fireEvent.change(screen.getByLabelText('Edad mínima (opcional)'), {
      target: { value: '18' },
    });
    fireEvent.change(screen.getByLabelText('Edad máxima (opcional)'), {
      target: { value: '30' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear campaña' }));

    await waitFor(() => expect(api.createMarketingCampaign).toHaveBeenCalledTimes(1));
    expect(api.createMarketingCampaign.mock.calls[0][0]).toEqual({
      title: 'Nueva temporada',
      message: 'Reserva tu cancha con descuento esta semana.',
      bannerUrl: uploadedBannerUrl,
      audience: { cityCode: '05001', minAge: 18, maxAge: 30 },
    });
    await waitFor(() =>
      expect(api.previewMarketingAudience).toHaveBeenCalledWith({
        cityCode: '05001',
        minAge: 18,
        maxAge: 30,
      }),
    );
  });

  it('no deja crear con un rango de edad imposible', async () => {
    await renderReady();

    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Nueva temporada' },
    });
    fireEvent.change(screen.getByLabelText('Mensaje'), {
      target: { value: 'Reserva tu cancha con descuento esta semana.' },
    });
    fireEvent.change(screen.getByLabelText('Subir banner'), {
      target: { files: [bannerFile()] },
    });
    fireEvent.change(screen.getByLabelText('Edad mínima (opcional)'), {
      target: { value: '30' },
    });
    fireEvent.change(screen.getByLabelText('Edad máxima (opcional)'), {
      target: { value: '18' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear campaña' }));

    const matches = await screen.findAllByText(
      'La edad mínima no puede superar la edad máxima.',
    );
    expect(matches.length).toBeGreaterThan(0);
    expect(api.createMarketingCampaign).not.toHaveBeenCalled();
  });

  it('rechaza un banner WebP: la API solo admite JPG o PNG', async () => {
    await renderReady();
    const webp = new File(['banner'], 'banner.webp', { type: 'image/webp' });
    fireEvent.change(screen.getByLabelText('Subir banner'), {
      target: { files: [webp] },
    });

    expect(await screen.findByText('Usa una imagen JPG o PNG.')).toBeTruthy();
    expect(api.uploadMarketingBanner).not.toHaveBeenCalled();
  });

  it('bloquea el formulario y las acciones si falla la consulta de campañas', async () => {
    api.fetchMarketingCampaigns.mockRejectedValueOnce(
      new ApiError(404, {
        status: 404,
        code: 'NOT_FOUND',
        message: 'No se encontró la ruta de campañas.',
      }),
    );
    renderPage();

    expect(await screen.findByText('No se encontró la ruta de campañas.')).toBeTruthy();
    expect((screen.getByLabelText('Título') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Mensaje') as HTMLTextAreaElement).disabled).toBe(true);
    expect((screen.getByLabelText('Subir banner') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Ciudad (opcional)') as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(
      (screen.getByRole('button', { name: 'Crear campaña' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Enviar por WhatsApp' })).toBeNull();
  });

  it('limpia el error de creación al pasar a editar un borrador', async () => {
    api.createMarketingCampaign.mockRejectedValueOnce(
      new ApiError(400, {
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'El título ya existe.',
      }),
    );
    await renderReady();
    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Nueva temporada' },
    });
    fireEvent.change(screen.getByLabelText('Mensaje'), {
      target: { value: 'Reserva tu cancha con descuento esta semana.' },
    });
    fireEvent.change(screen.getByLabelText('Subir banner'), {
      target: { files: [bannerFile()] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear campaña' }));
    expect(await screen.findByText('El título ya existe.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(screen.queryByText('El título ya existe.')).toBeNull();
    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Torneo actualizado' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(api.updateMarketingCampaign).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText('Campaña «Torneo actualizado» actualizada.'),
    ).toBeTruthy();
    expect(screen.queryByText('El título ya existe.')).toBeNull();
  });

  it('no envía una campaña con cambios sin guardar', async () => {
    await renderReady();
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Torneo sin guardar' },
    });

    expect(
      (screen.getByRole('button', { name: 'Enviar por WhatsApp' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar edición' }));
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Enviar por WhatsApp' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
  });

  it('bloquea el envío mientras hay un guardado pendiente', async () => {
    await renderReady();
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Torneo actualizado' },
    });
    let resolveUpdate: ((campaign: typeof draftCampaign) => void) | undefined;
    api.updateMarketingCampaign.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUpdate = resolve;
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(api.updateMarketingCampaign).toHaveBeenCalledTimes(1));

    expect(
      (screen.getByRole('button', { name: 'Enviar por WhatsApp' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Editar' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    resolveUpdate?.({ ...draftCampaign, title: 'Torneo actualizado' });
    expect(
      await screen.findByText('Campaña «Torneo actualizado» actualizada.'),
    ).toBeTruthy();
  });

  it('bloquea el cambio de campaña mientras se sube el banner', async () => {
    api.fetchMarketingCampaigns.mockResolvedValue([draftCampaign, secondDraft]);
    let resolveUpload: ((url: string) => void) | undefined;
    api.uploadMarketingBanner.mockReturnValueOnce(
      new Promise<string>((resolve) => {
        resolveUpload = resolve;
      }),
    );
    await renderReady();
    await screen.findByText('Segundo borrador');
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0]);
    fireEvent.change(screen.getByLabelText('Subir banner'), {
      target: { files: [bannerFile()] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(api.uploadMarketingBanner).toHaveBeenCalledTimes(1));

    const editButtons = screen.getAllByRole('button', {
      name: 'Editar',
    }) as HTMLButtonElement[];
    expect(editButtons.every((button) => button.disabled)).toBe(true);
    // Aunque se pulse la otra campaña durante la subida, el formulario no cambia.
    fireEvent.click(editButtons[1]);
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe(
      draftCampaign.title,
    );

    resolveUpload?.(uploadedBannerUrl);
    await waitFor(() => expect(api.updateMarketingCampaign).toHaveBeenCalledTimes(1));
    expect(api.updateMarketingCampaign.mock.calls[0][0]).toBe(draftCampaign.id);
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('button', { name: 'Editar' })
          .every((button) => !(button as HTMLButtonElement).disabled),
      ).toBe(true),
    );

    // Ya sin subida pendiente, B conserva su propio banner.
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[1]);
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe(
      secondDraft.title,
    );
    expect(
      (screen.getByRole('img', { name: 'Banner de la campaña' }) as HTMLImageElement)
        .src,
    ).toBe(secondDraft.bannerUrl);
  });

  it('refresca la campaña tras un envío incierto y no ofrece reenviarla', async () => {
    api.fetchMarketingCampaigns
      .mockResolvedValueOnce([draftCampaign, sentCampaign])
      .mockResolvedValue([
        {
          ...draftCampaign,
          status: 'sent',
          recipients: 2,
          sent: 2,
          sentAt: '2026-12-31T12:00:00.000Z',
        },
        sentCampaign,
      ]);
    api.sendMarketingCampaign.mockRejectedValueOnce(
      new ApiError(504, {
        status: 504,
        code: 'WHATSAPP_TIMEOUT',
        message: 'WhatsApp no respondió a tiempo.',
      }),
    );
    await renderReady();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByText('Enviada a 2 de 2 clientes.')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Enviar por WhatsApp' })).toBeNull(),
    );
  });

  it('mantiene bloqueado el reenvío cuando no puede verificar el estado', async () => {
    api.fetchMarketingCampaigns
      .mockResolvedValueOnce([draftCampaign, sentCampaign])
      .mockRejectedValueOnce(new Error('Sin red'));
    api.sendMarketingCampaign.mockRejectedValueOnce(
      new ApiError(0, {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'No pudimos conectar con el servidor.',
      }),
    );
    await renderReady();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));

    expect(
      await screen.findByText(/No pudimos confirmar si la campaña se envió/),
    ).toBeTruthy();
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Enviar por WhatsApp' }) as HTMLButtonElement)
          .disabled,
      ).toBe(true),
    );

    api.fetchMarketingCampaigns.mockResolvedValue([
      {
        ...draftCampaign,
        status: 'sent',
        recipients: 2,
        sent: 2,
        sentAt: '2026-12-31T12:00:00.000Z',
      },
      sentCampaign,
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Comprobar estado' }));

    expect(await screen.findByText('Enviada a 2 de 2 clientes.')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Comprobar estado' })).toBeNull(),
    );
    expect(screen.queryByRole('button', { name: 'Enviar por WhatsApp' })).toBeNull();
  });

  it('muestra el error y permite reintentar si el refresco confirma el borrador', async () => {
    api.fetchMarketingCampaigns.mockResolvedValue([draftCampaign, sentCampaign]);
    api.sendMarketingCampaign.mockRejectedValueOnce(
      new ApiError(400, {
        status: 400,
        code: 'MARKETING_TEMPLATE_NOT_READY',
        message: 'Revisa la plantilla antes de enviar.',
      }),
    );
    await renderReady();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByText('Revisa la plantilla antes de enviar.')).toBeTruthy();
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Enviar por WhatsApp' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
  });

  it('limpia el error de envío al abrir el diálogo de otra campaña', async () => {
    api.fetchMarketingCampaigns.mockResolvedValue([draftCampaign, secondDraft]);
    api.sendMarketingCampaign.mockRejectedValueOnce(
      new ApiError(400, {
        status: 400,
        code: 'MARKETING_TEMPLATE_NOT_READY',
        message: 'La plantilla aún no está aprobada.',
      }),
    );
    await renderReady();
    await screen.findByText('Segundo borrador');
    fireEvent.click(screen.getAllByRole('button', { name: 'Enviar por WhatsApp' })[0]);
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('La plantilla aún no está aprobada.')).toBeTruthy();

    await waitFor(() =>
      expect(
        (
          screen.getAllByRole('button', {
            name: 'Enviar por WhatsApp',
          })[1] as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Enviar por WhatsApp' })[1]);
    const secondDialog = await screen.findByRole('alertdialog');
    expect(within(secondDialog).getByText(/Segundo borrador/)).toBeTruthy();
    expect(
      within(secondDialog).queryByText('La plantilla aún no está aprobada.'),
    ).toBeNull();
  });

  it('no guarda si hay una ciudad escrita sin seleccionar y permite vaciar el campo', async () => {
    await renderReady();
    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Nueva temporada' },
    });
    fireEvent.change(screen.getByLabelText('Mensaje'), {
      target: { value: 'Reserva tu cancha con descuento esta semana.' },
    });
    fireEvent.change(screen.getByLabelText('Subir banner'), {
      target: { files: [bannerFile()] },
    });
    const cityInput = screen.getByLabelText('Ciudad (opcional)');
    await waitFor(() =>
      expect((cityInput as HTMLInputElement).placeholder).toBe('Buscar ciudad'),
    );

    fireEvent.change(cityInput, { target: { value: 'Bogotá' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear campaña' }));

    const errors = await screen.findAllByText(
      'Selecciona una ciudad de la lista o deja el campo vacío.',
    );
    expect(errors.length).toBeGreaterThan(0);
    expect(api.createMarketingCampaign).not.toHaveBeenCalled();

    fireEvent.change(cityInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear campaña' }));

    await waitFor(() => expect(api.createMarketingCampaign).toHaveBeenCalledTimes(1));
    expect(api.createMarketingCampaign.mock.calls[0][0].audience).toEqual({
      cityCode: null,
      minAge: null,
      maxAge: null,
    });
  });

  it('limpia la búsqueda de ciudad al cambiar de campaña', async () => {
    await renderReady();
    await screen.findByText('Torneo de fin de semana');
    const cityInput = screen.getByLabelText('Ciudad (opcional)');
    await waitFor(() =>
      expect((cityInput as HTMLInputElement).placeholder).toBe('Buscar ciudad'),
    );
    fireEvent.change(cityInput, { target: { value: 'Bogotá' } });
    expect((cityInput as HTMLInputElement).value).toBe('Bogotá');

    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));

    expect((cityInput as HTMLInputElement).value).toBe('');
  });

  it('trata 18.0 como la misma edad guardada 18 al detectar cambios', async () => {
    const withAge = {
      ...draftCampaign,
      audience: { cityCode: null, cityName: null, minAge: 18, maxAge: 30 },
    };
    api.fetchMarketingCampaigns.mockResolvedValue([withAge, sentCampaign]);
    await renderReady();
    await screen.findByText('Torneo de fin de semana');
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    const sendButton = () =>
      screen.getByRole('button', { name: 'Enviar por WhatsApp' }) as HTMLButtonElement;

    fireEvent.change(screen.getByLabelText('Edad mínima (opcional)'), {
      target: { value: '18.0' },
    });
    expect(sendButton().disabled).toBe(false);

    fireEvent.change(screen.getByLabelText('Edad mínima (opcional)'), {
      target: { value: '18.5' },
    });
    expect(sendButton().disabled).toBe(true);
  });

  it('muestra la audiencia guardada en la confirmación del envío', async () => {
    api.fetchMarketingCampaigns.mockResolvedValue([
      {
        ...draftCampaign,
        audience: { cityCode: '11001', cityName: 'Bogotá', minAge: 18, maxAge: 30 },
      },
      sentCampaign,
    ]);
    await renderReady();
    await screen.findByText('Torneo de fin de semana');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/Audiencia: Bogotá · 18 a 30 años/)).toBeTruthy();
  });

  it('limpia el input de archivo para volver a elegir el mismo banner', async () => {
    await renderReady();
    const input = screen.getByLabelText('Subir banner') as HTMLInputElement;
    const descriptor = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!;
    const setValue = vi.fn((value: string) => descriptor.set!.call(input, value));
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: () => descriptor.get!.call(input),
      set: setValue,
    });
    const file = bannerFile();

    fireEvent.change(input, { target: { files: [file] } });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(setValue).toHaveBeenCalledWith('');
    setValue.mockClear();

    fireEvent.change(input, { target: { files: [file] } });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2);
    expect(setValue).toHaveBeenCalledWith('');
  });

  it('bloquea el envío si hay una ciudad escrita sin seleccionar al editar un borrador', async () => {
    await renderReady();
    const cityInput = screen.getByLabelText('Ciudad (opcional)');
    await waitFor(() =>
      expect((cityInput as HTMLInputElement).placeholder).toBe('Buscar ciudad'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    const sendButton = () =>
      screen.getByRole('button', {
        name: 'Enviar por WhatsApp',
      }) as HTMLButtonElement;
    expect(sendButton().disabled).toBe(false);

    fireEvent.change(cityInput, { target: { value: 'Bogotá' } });
    expect(sendButton().disabled).toBe(true);

    fireEvent.change(cityInput, { target: { value: '' } });
    expect(sendButton().disabled).toBe(false);
  });

  it('mantiene «Comprobar estado» visible y bloquea otros envíos mientras no se verifica', async () => {
    api.fetchMarketingCampaigns
      .mockResolvedValueOnce([draftCampaign, secondDraft])
      .mockRejectedValueOnce(new Error('Sin red'));
    api.sendMarketingCampaign.mockRejectedValueOnce(
      new ApiError(0, {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'No pudimos conectar con el servidor.',
      }),
    );
    await renderReady();
    await screen.findByText('Segundo borrador');
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Enviar por WhatsApp' })[0],
    );
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));

    expect(
      await screen.findByText(/No pudimos confirmar si la campaña se envió/),
    ).toBeTruthy();

    // La lista se recarga con éxito sin pasar por reconcileSend: el bloqueo
    // por envío incierto debe seguir activo aunque la consulta ya no falle.
    api.fetchMarketingCampaigns.mockResolvedValue([draftCampaign, secondDraft]);
    await act(async () => {
      await activeQueryClient.refetchQueries({ queryKey: marketingKeys.list() });
    });
    await waitFor(() =>
      expect(
        (screen.getByLabelText('Título') as HTMLInputElement).disabled,
      ).toBe(false),
    );
    expect(
      screen.getByRole('button', { name: 'Comprobar estado' }),
    ).toBeTruthy();
    const sendButtons = screen.getAllByRole('button', {
      name: 'Enviar por WhatsApp',
    }) as HTMLButtonElement[];
    expect(sendButtons).toHaveLength(2);
    expect(sendButtons.every((button) => button.disabled)).toBe(true);

    fireEvent.click(sendButtons[1]);

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Comprobar estado' }),
    ).toBeTruthy();
  });

  it('conserva el bloqueo si la campaña no aparece en la lista al verificar', async () => {
    api.fetchMarketingCampaigns
      .mockResolvedValueOnce([draftCampaign, sentCampaign])
      .mockResolvedValueOnce([secondDraft])
      .mockResolvedValueOnce([draftCampaign, sentCampaign]);
    api.sendMarketingCampaign.mockRejectedValueOnce(
      new ApiError(504, {
        status: 504,
        code: 'WHATSAPP_TIMEOUT',
        message: 'WhatsApp no respondió a tiempo.',
      }),
    );
    await renderReady();
    fireEvent.click(
      screen.getByRole('button', { name: 'Enviar por WhatsApp' }),
    );
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));

    expect(
      await screen.findByText(
        /no apareció en la lista; su estado sigue sin confirmar/,
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Comprobar estado' }),
    ).toBeTruthy();
    expect(screen.queryByText('Enviada a 2 de 2 clientes.')).toBeNull();
    await screen.findByText('Segundo borrador');
    const blockedSend = screen.getByRole('button', {
      name: 'Enviar por WhatsApp',
    }) as HTMLButtonElement;
    expect(blockedSend.disabled).toBe(true);
    fireEvent.click(blockedSend);
    expect(screen.queryByRole('alertdialog')).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Comprobar estado' }),
    );

    expect(
      await screen.findByText('La campaña sigue en borrador.'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(
        (
          screen.getByRole('button', {
            name: 'Enviar por WhatsApp',
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    expect(
      screen.queryByRole('button', { name: 'Comprobar estado' }),
    ).toBeNull();
  });
});
