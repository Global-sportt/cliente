/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('../../components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => null,
}));
vi.mock('../../components/ToastProvider', () => ({
  useToast: () => toast,
}));
vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    establishmentId: 'est-1',
    pendingEstablishments: false,
    venues: [],
    timeZone: 'America/Bogota',
    today: '2026-12-05',
  }),
}));
import { installTransport } from '../../api/testTransport';
import {
  listPromoCodes,
  listPromotions,
  resetOwnerContent,
} from '../../mocks/ownerContentStore';

let transport: ReturnType<typeof installTransport>;
import { CodigosPage } from './CodigosPage';
import { NoticiasPage } from './NoticiasPage';
import { PromocionesPage } from './PromocionesPage';

function renderWithRouter(
  ui: ReactElement,
  options?: { initialEntries?: string[] },
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={options?.initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('pantallas de contenido del dueño', () => {
  afterEach(() => {
    transport?.restore();
    cleanup();
  });

  beforeEach(() => {
    resetOwnerContent();
    toast.success.mockReset();
    toast.error.mockReset();
    transport = installTransport((config) => {
      if (config.url?.includes('/customers')) {
        return { status: 200, data: [] };
      }
      return { status: 200, data: null };
    });
  });

  it('noticias lista la siembra y publica una nueva', async () => {
    renderWithRouter(<NoticiasPage />);

    expect(await screen.findByText('¡Nuevas canchas disponibles!')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Título/), {
      target: { value: 'Noticia de prueba' },
    });
    fireEvent.change(screen.getByLabelText(/Categoría/), {
      target: { value: 'Eventos' },
    });
    fireEvent.change(screen.getByLabelText(/Contenido/), {
      target: { value: 'Cuerpo de la noticia' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    expect(await screen.findByText('Noticia de prueba')).toBeTruthy();
    expect(toast.success).toHaveBeenCalled();
  });

  it('noticias valida antes de publicar', async () => {
    renderWithRouter(<NoticiasPage />);
    await screen.findByText('¡Nuevas canchas disponibles!');

    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    expect(screen.getByText('Escribe un título de al menos 3 caracteres.')).toBeTruthy();
    expect(screen.getByText('Selecciona una categoría.')).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('noticias edita una noticia existente y conserva los cambios', async () => {
    renderWithRouter(<NoticiasPage />);
    await screen.findByText('¡Nuevas canchas disponibles!');

    fireEvent.click(
      screen.getByRole('button', { name: 'Editar ¡Nuevas canchas disponibles!' }),
    );

    expect(screen.getByRole('heading', { name: /Editar noticia/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Título/), {
      target: { value: 'Noticia editada en el panel' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Noticia editada en el panel')).toBeTruthy();
    expect(toast.success).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Noticia actualizada' }),
    );
  });

  it('noticias muestra el detalle, valida la vigencia y actualiza la fecha', async () => {
    renderWithRouter(<NoticiasPage />);
    await screen.findByText('¡Nuevas canchas disponibles!');

    fireEvent.click(
      screen.getByRole('button', { name: 'Ver ¡Nuevas canchas disponibles!' }),
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Detalle de noticia')).toBeTruthy();

    const validity = within(dialog).getByLabelText('Actualizar vigencia');
    fireEvent.change(validity, { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar vigencia' }));
    expect(within(dialog).getByRole('alert').textContent).toBe(
      'Selecciona una fecha de vigencia.',
    );

    fireEvent.change(validity, { target: { value: '2026-12-01' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar vigencia' }));
    expect(within(dialog).getByRole('alert').textContent).toBe(
      'La vigencia no puede quedar en el pasado.',
    );

    fireEvent.change(validity, { target: { value: '2026-12-20' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar vigencia' }));
    expect(toast.success).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Vigencia actualizada' }),
    );

    // La fecha debe quedar guardada en la noticia, no solo en el aviso.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar detalle' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Ver ¡Nuevas canchas disponibles!' }),
    );
    const reopened = screen.getByRole('dialog');
    expect(
      within(reopened).getByText(/Vigencia: hasta el 20\/12\/2026/),
    ).toBeTruthy();

    fireEvent.click(within(reopened).getByRole('button', { name: 'Editar noticia' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: /Editar noticia/ })).toBeTruthy();
  });

  it('promociones pinta el listado', async () => {
    renderWithRouter(<PromocionesPage />);

    expect(await screen.findByText('20% de descuento en canchas')).toBeTruthy();
    expect(screen.getByText('Combo Deportivo')).toBeTruthy();
  });

  it('asocia un código opcional a la promoción y permite guardar sin código', async () => {
    renderWithRouter(<PromocionesPage />);
    await screen.findByText('20% de descuento en canchas');

    fireEvent.change(screen.getByLabelText(/^Título/), {
      target: { value: 'Martes de pádel' },
    });
    fireEvent.change(screen.getByLabelText(/^Categoría/), {
      target: { value: 'Descuentos' },
    });
    fireEvent.change(screen.getByLabelText(/^Fecha de inicio/), {
      target: { value: '2026-12-05' },
    });
    fireEvent.change(screen.getByLabelText(/^Fecha de fin/), {
      target: { value: '2026-12-20' },
    });
    fireEvent.change(screen.getByLabelText(/^Código de descuento \(opcional\)/), {
      target: { value: 'est-1:code:2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar promoción' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    const created = listPromotions('est-1').find(
      (item) => item.title === 'Martes de pádel',
    );
    expect(created).toBeTruthy();
    expect(
      listPromoCodes('est-1').find((code) => code.id === 'est-1:code:2')?.promotionId,
    ).toBe(created?.id);

    // El código es opcional: la promoción se guarda igual sin elegir uno.
    fireEvent.change(screen.getByLabelText(/^Título/), {
      target: { value: 'Jueves sin código' },
    });
    fireEvent.change(screen.getByLabelText(/^Categoría/), {
      target: { value: 'Descuentos' },
    });
    fireEvent.change(screen.getByLabelText(/^Fecha de inicio/), {
      target: { value: '2026-12-05' },
    });
    fireEvent.change(screen.getByLabelText(/^Fecha de fin/), {
      target: { value: '2026-12-21' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar promoción' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
    expect(
      listPromotions('est-1').some((item) => item.title === 'Jueves sin código'),
    ).toBe(true);
  });

  it('códigos pinta la siembra, genera y exige la promoción', async () => {
    renderWithRouter(<CodigosPage />);

    expect(await screen.findByText('DIELUZ20')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Generar código/i }));
    const codeInput = screen.getByLabelText(/Código promocional/) as HTMLInputElement;
    expect(codeInput.value.length).toBe(8);

    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));

    expect(await screen.findByText('Selecciona la promoción.')).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('preselecciona un cliente desde clientId y persiste sus datos al crear', async () => {
    transport.setHandler((config) => {
      if (config.url?.includes('/customers')) {
        return {
          status: 200,
          data: [
            {
              id: 'api-client-99',
              displayName: 'Ana API',
              email: 'ana@api.com',
              bookingsCount: 2,
              lastBookingAt: '2026-12-01T10:00:00.000Z',
            },
          ],
        };
      }
      return { status: 200, data: null };
    });

    renderWithRouter(<CodigosPage />, {
      initialEntries: ['/?clientId=api-client-99'],
    });

    await screen.findByText('DIELUZ20');

    await waitFor(() => {
      expect(
        screen.getByRole('option', { name: 'Ana API · ana@api.com' }),
      ).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Código promocional/), {
      target: { value: 'APICLIENT' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));

    expect(await screen.findByText('APICLIENT')).toBeTruthy();
    const created = listPromoCodes('est-1').find((code) => code.code === 'APICLIENT');
    expect(created?.clientId).toBe('api-client-99');
    expect(created?.clientName).toBe('Ana API');
    expect(created?.clientEmail).toBe('ana@api.com');
    expect(toast.success).toHaveBeenCalled();
  });
});