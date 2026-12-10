/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

import { resetOwnerContent } from '../../mocks/ownerContentStore';
import { CodigosPage } from './CodigosPage';
import { NoticiasPage } from './NoticiasPage';
import { PromocionesPage } from './PromocionesPage';

describe('pantallas de contenido del dueño', () => {
  afterEach(cleanup);

  beforeEach(() => {
    resetOwnerContent();
    toast.success.mockReset();
    toast.error.mockReset();
  });

  it('noticias lista la siembra y publica una nueva', async () => {
    render(<NoticiasPage />);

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
    render(<NoticiasPage />);
    await screen.findByText('¡Nuevas canchas disponibles!');

    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    expect(screen.getByText('Escribe un título de al menos 3 caracteres.')).toBeTruthy();
    expect(screen.getByText('Selecciona una categoría.')).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('noticias edita una noticia existente y conserva los cambios', async () => {
    render(<NoticiasPage />);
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
    render(<NoticiasPage />);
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

    fireEvent.click(within(dialog).getByRole('button', { name: 'Editar noticia' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: /Editar noticia/ })).toBeTruthy();
  });

  it('promociones pinta el listado', async () => {
    render(<PromocionesPage />);

    expect(await screen.findByText('20% de descuento en canchas')).toBeTruthy();
    expect(screen.getByText('Combo Deportivo')).toBeTruthy();
  });

  it('códigos pinta la siembra, genera y exige la promoción', async () => {
    render(<CodigosPage />);

    expect(await screen.findByText('DIELUZ20')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Generar código/i }));
    const codeInput = screen.getByLabelText(/Código promocional/) as HTMLInputElement;
    expect(codeInput.value.length).toBe(8);

    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));

    expect(await screen.findByText('Selecciona la promoción.')).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
