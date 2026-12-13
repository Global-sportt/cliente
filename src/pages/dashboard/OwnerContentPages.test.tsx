/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewsItem } from '../../api/news';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const authz = vi.hoisted(() => ({ canPublish: true, canGeneral: true }));
const newsState = vi.hoisted(() => ({
  venue: [] as NewsItem[],
  general: [] as NewsItem[],
}));
const newsApi = vi.hoisted(() => ({
  fetchVenueNews: vi.fn(),
  fetchGeneralNews: vi.fn(),
  publishVenueNews: vi.fn(),
  publishGeneralNews: vi.fn(),
}));

vi.mock('../../components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => null,
}));
vi.mock('../../auth/useCapabilities', () => ({
  useCapabilities: () => ({
    requireCapability: (code: string) => authz.canPublish && code === 'noticias.crear',
    isLoading: false,
    error: null,
  }),
}));
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    permissions: {
      'news:create': authz.canGeneral ? 'platform' : 'establishment',
    },
    requirePermission: (code: string, options?: { scope?: string }) => {
      if (code !== 'news:create' || !authz.canPublish) return false;
      if (options?.scope === 'platform') return authz.canGeneral;
      return true;
    },
    isLoading: false,
  }),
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
vi.mock('../../api/news', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/news')>();
  return {
    ...actual,
    fetchVenueNews: newsApi.fetchVenueNews,
    fetchGeneralNews: newsApi.fetchGeneralNews,
    publishVenueNews: newsApi.publishVenueNews,
    publishGeneralNews: newsApi.publishGeneralNews,
  };
});

import { installTransport } from '../../api/testTransport';
import { listPromoCodes, resetOwnerContent } from '../../mocks/ownerContentStore';
import { CodigosPage } from './CodigosPage';
import { NoticiasPage } from './NoticiasPage';
import { PromocionesPage } from './PromocionesPage';

let transport: ReturnType<typeof installTransport>;

function news(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: 'news-1',
    establishmentId: 'est-1',
    authorId: 'user-1',
    title: 'Torneo de fin de semana',
    body: 'Inscripciones abiertas en la sede.',
    publishedAt: '2026-12-10T10:00:00.000Z',
    endsAt: null,
    ...overrides,
  };
}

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
    authz.canPublish = true;
    authz.canGeneral = true;
    newsState.venue = [news()];
    newsState.general = [];
    toast.success.mockReset();
    toast.error.mockReset();
    newsApi.fetchVenueNews.mockReset();
    newsApi.fetchGeneralNews.mockReset();
    newsApi.publishVenueNews.mockReset();
    newsApi.publishGeneralNews.mockReset();
    newsApi.fetchVenueNews.mockImplementation(async () => ({
      items: newsState.venue,
      nextCursor: null,
      hasMore: false,
    }));
    newsApi.fetchGeneralNews.mockImplementation(async () => ({
      items: newsState.general,
      nextCursor: null,
      hasMore: false,
    }));
    newsApi.publishVenueNews.mockImplementation(
      async (establishmentId: string, input: { title: string; body: string }) => {
        const created = news({
          id: 'news-created',
          establishmentId,
          title: input.title,
          body: input.body,
        });
        newsState.venue = [created, ...newsState.venue];
        return created;
      },
    );
    newsApi.publishGeneralNews.mockImplementation(
      async (input: { title: string; body: string }) => {
        const created = news({
          id: 'news-general',
          establishmentId: null,
          title: input.title,
          body: input.body,
        });
        newsState.general = [created, ...newsState.general];
        return created;
      },
    );
    transport = installTransport((config) => {
      if (config.url?.includes('/customers')) {
        return { status: 200, data: [] };
      }
      return { status: 200, data: null };
    });
  });

  it('noticias lista lo que sirve el API', async () => {
    renderWithRouter(<NoticiasPage />);

    expect(await screen.findByText('Torneo de fin de semana')).toBeTruthy();
    expect(newsApi.fetchVenueNews).toHaveBeenCalledWith('est-1', { limit: 50 });
  });

  it('publica una noticia de sede contra el API', async () => {
    renderWithRouter(<NoticiasPage />);
    await screen.findByText('Torneo de fin de semana');

    fireEvent.change(screen.getByLabelText(/Título/), {
      target: { value: 'Noticia de prueba' },
    });
    fireEvent.change(screen.getByLabelText(/Contenido/), {
      target: { value: 'Cuerpo de la noticia' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    expect(await screen.findByText('Noticia de prueba')).toBeTruthy();
    expect(newsApi.publishVenueNews).toHaveBeenCalledWith('est-1', {
      title: 'Noticia de prueba',
      body: 'Cuerpo de la noticia',
    });
    expect(newsApi.publishGeneralNews).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Noticia publicada' }),
    );
  });

  it('envía la vigencia opcional como instante ISO', async () => {
    renderWithRouter(<NoticiasPage />);
    await screen.findByText('Torneo de fin de semana');

    fireEvent.change(screen.getByLabelText(/Título/), {
      target: { value: 'Con vigencia' },
    });
    fireEvent.change(screen.getByLabelText(/Contenido/), {
      target: { value: 'Cuerpo' },
    });
    fireEvent.change(screen.getByLabelText(/Fecha de fin/), {
      target: { value: '2030-01-05' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    await waitFor(() => expect(newsApi.publishVenueNews).toHaveBeenCalled());
    const [, input] = newsApi.publishVenueNews.mock.calls[0];
    expect(input.endsAt).toMatch(/^2030-01-0[56]T.*Z$/);
  });

  it('rechaza una vigencia en el pasado sin llamar al API', async () => {
    renderWithRouter(<NoticiasPage />);
    await screen.findByText('Torneo de fin de semana');

    fireEvent.change(screen.getByLabelText(/Título/), {
      target: { value: 'Vencida' },
    });
    fireEvent.change(screen.getByLabelText(/Contenido/), {
      target: { value: 'Cuerpo' },
    });
    fireEvent.change(screen.getByLabelText(/Fecha de fin/), {
      target: { value: '2026-01-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    expect(
      screen.getByText('La vigencia no puede quedar en el pasado.'),
    ).toBeTruthy();
    expect(newsApi.publishVenueNews).not.toHaveBeenCalled();
  });

  it('oculta el formulario cuando no hay permiso ni capacidad', async () => {
    authz.canPublish = false;
    authz.canGeneral = false;
    renderWithRouter(<NoticiasPage />);

    expect(await screen.findByText('Torneo de fin de semana')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Crear noticia/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publicar noticia' })).toBeNull();
    expect(
      screen.getByText(/Tu plan o tus permisos no permiten publicar noticias/),
    ).toBeTruthy();
  });

  it('publica una noticia general cuando el permiso es de plataforma', async () => {
    renderWithRouter(<NoticiasPage />);
    await screen.findByText('Torneo de fin de semana');

    fireEvent.change(screen.getByLabelText(/Título/), {
      target: { value: 'Aviso general del portal' },
    });
    fireEvent.change(screen.getByLabelText(/Contenido/), {
      target: { value: 'Contenido para todas las sedes' },
    });
    fireEvent.change(screen.getByLabelText(/Alcance/), {
      target: { value: 'general' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    await waitFor(() =>
      expect(newsApi.publishGeneralNews).toHaveBeenCalledWith({
        title: 'Aviso general del portal',
        body: 'Contenido para todas las sedes',
      }),
    );
    expect(newsApi.publishVenueNews).not.toHaveBeenCalled();
    expect(await screen.findByText('Aviso general del portal')).toBeTruthy();
  });

  it('noticias valida antes de publicar', async () => {
    renderWithRouter(<NoticiasPage />);
    await screen.findByText('Torneo de fin de semana');

    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    expect(
      screen.getByText('Escribe un título de al menos 3 caracteres.'),
    ).toBeTruthy();
    expect(screen.getByText('Escribe el contenido de la noticia.')).toBeTruthy();
    expect(newsApi.publishVenueNews).not.toHaveBeenCalled();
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
