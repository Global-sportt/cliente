/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
vi.mock('../../api/customers', () => ({
  customerKeys: { list: (id: string) => ['customers', id] as const },
  fetchEstablishmentCustomers: vi.fn().mockResolvedValue([]),
}));

import { resetOwnerContent } from '../../mocks/ownerContentStore';
import { CodigosPage } from './CodigosPage';
import { NoticiasPage } from './NoticiasPage';
import { PromocionesPage } from './PromocionesPage';

function renderWithRouter(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('pantallas de contenido del dueño', () => {
  afterEach(cleanup);

  beforeEach(() => {
    resetOwnerContent();
    toast.success.mockReset();
    toast.error.mockReset();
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

  it('promociones pinta el listado', async () => {
    renderWithRouter(<PromocionesPage />);

    expect(await screen.findByText('20% de descuento en canchas')).toBeTruthy();
    expect(screen.getByText('Combo Deportivo')).toBeTruthy();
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
});
