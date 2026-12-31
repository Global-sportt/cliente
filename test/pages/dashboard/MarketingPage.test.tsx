/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BANNER_URL,
  bannerFile,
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
  uploadMarketingBanner: vi.fn(),
}));

vi.mock('../../../src/dashboard/useMasterAccess', () => ({
  useMasterAccess: () => master,
}));
vi.mock('../../../src/api/marketing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/marketing')>();
  return {
    ...actual,
    fetchMarketingCampaigns: api.fetchMarketingCampaigns,
    createMarketingCampaign: api.createMarketingCampaign,
    updateMarketingCampaign: api.updateMarketingCampaign,
    sendMarketingCampaign: api.sendMarketingCampaign,
  };
});
vi.mock('../../../src/api/uploads', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/uploads')>();
  return { ...actual, uploadMarketingBanner: api.uploadMarketingBanner };
});

import { MarketingPage } from '../../../src/pages/dashboard/MarketingPage';

afterEach(cleanup);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/panel/admin/marketing']}>
        <MarketingPage />
      </MemoryRouter>
    </QueryClientProvider>,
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
    renderPage();

    await screen.findByText('Torneo de fin de semana');
    expect(screen.getByText('Vacaciones de mitad de año')).toBeTruthy();
    expect(screen.getByText('Borrador')).toBeTruthy();
    expect(screen.getByText('Enviada')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Editar' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Enviar por WhatsApp' })).toHaveLength(1);
  });

  it('exige banner antes de crear la campaña', async () => {
    renderPage();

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
    renderPage();

    fireEvent.change(screen.getByLabelText('Subir banner'), {
      target: { files: [invalidBannerFile()] },
    });

    expect(await screen.findByText('Usa una imagen JPG, PNG o WebP.')).toBeTruthy();
    expect(api.uploadMarketingBanner).not.toHaveBeenCalled();
  });

  it('sube el banner y crea el borrador con el título y el mensaje', async () => {
    renderPage();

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
    });
    expect(
      await screen.findByText('Campaña «Nueva temporada» guardada como borrador.'),
    ).toBeTruthy();
  });

  it('edita el borrador seleccionado sin volver a subir el banner', async () => {
    renderPage();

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
      },
    ]);
    expect(api.uploadMarketingBanner).not.toHaveBeenCalled();
  });

  it('envía la campaña tras confirmar y muestra el resultado', async () => {
    renderPage();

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
});
