/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewsItem, NewsPage } from '../api/news';
import { ApiError } from '../api/client';
import { PublicNewsDetailPage } from './PublicNewsDetailPage';
import { PublicNewsPage } from './PublicNewsPage';

const api = vi.hoisted(() => ({
  fetchPublicNews: vi.fn(),
  fetchPublicNewsItem: vi.fn(),
}));

vi.mock('../api/news', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/news')>();
  return {
    ...actual,
    fetchPublicNews: api.fetchPublicNews,
    fetchPublicNewsItem: api.fetchPublicNewsItem,
  };
});

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'anonymous' }),
}));

afterEach(cleanup);

beforeEach(() => {
  api.fetchPublicNews.mockReset();
  api.fetchPublicNewsItem.mockReset();
});

function page(items: NewsItem[], extra: Partial<NewsPage> = {}): NewsPage {
  return { items, nextCursor: null, hasMore: false, ...extra };
}

function news(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: 'news-1',
    establishmentId: 'est-1',
    title: 'Torneo de fin de semana',
    body: 'Inscripciones abiertas en la sede.\n\nCupos limitados.',
    publishedAt: '2026-12-10T10:00:00.000Z',
    endsAt: null,
    ...overrides,
  };
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/noticias" element={<PublicNewsPage />} />
          <Route path="/noticias/:newsId" element={<PublicNewsDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('listado público de noticias', () => {
  it('muestra un vacío honesto cuando el API no devuelve noticias', async () => {
    api.fetchPublicNews.mockResolvedValue(page([]));

    renderAt('/noticias');

    expect(
      await screen.findByText(/Todavía no hay noticias publicadas/),
    ).toBeTruthy();
    expect(screen.getByText(/No mostramos/)).toBeTruthy();
    expect(api.fetchPublicNews).toHaveBeenCalledWith({
      limit: 20,
      cursor: undefined,
    });
  });

  it('lista lo que sirve el API y filtra por alcance derivado', async () => {
    api.fetchPublicNews.mockResolvedValue(
      page([
        news(),
        news({
          id: 'news-2',
          establishmentId: null,
          title: 'Aviso para todas las sedes',
        }),
      ]),
    );

    renderAt('/noticias');

    expect(await screen.findByText('Torneo de fin de semana')).toBeTruthy();
    expect(screen.getByText('Aviso para todas las sedes')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Generales/ }));

    expect(screen.getByText('Aviso para todas las sedes')).toBeTruthy();
    expect(screen.queryByText('Torneo de fin de semana')).toBeNull();
  });

  it('pide la página siguiente cuando el servidor anuncia más', async () => {
    api.fetchPublicNews
      .mockResolvedValueOnce(page([news()], { hasMore: true, nextCursor: 'c-2' }))
      .mockResolvedValueOnce(page([news({ id: 'news-3', title: 'Segunda página' })]));

    renderAt('/noticias');

    fireEvent.click(await screen.findByRole('button', { name: 'Cargar más noticias' }));

    expect(await screen.findByText('Segunda página')).toBeTruthy();
    expect(api.fetchPublicNews).toHaveBeenLastCalledWith({
      limit: 20,
      cursor: 'c-2',
    });
  });

  it('permite cargar más cuando el filtro vacía la primera página', async () => {
    api.fetchPublicNews
      .mockResolvedValueOnce(page([news()], { hasMore: true, nextCursor: 'c-2' }))
      .mockResolvedValueOnce(
        page([
          news({
            id: 'news-2',
            establishmentId: null,
            title: 'Aviso general de la segunda página',
          }),
        ]),
      );

    renderAt('/noticias');

    expect(await screen.findByText('Torneo de fin de semana')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Generales/ }));

    // El filtro deja la página vacía, pero el feed no está agotado: no se
    // afirma que no existan y se ofrece seguir cargando.
    expect(screen.queryByText(/Todavía no hay noticias/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más noticias' }));

    expect(
      await screen.findByText('Aviso general de la segunda página'),
    ).toBeTruthy();
    expect(api.fetchPublicNews).toHaveBeenLastCalledWith({
      limit: 20,
      cursor: 'c-2',
    });
  });

  it('solo afirma que no hay generales cuando el feed está agotado', async () => {
    api.fetchPublicNews.mockResolvedValue(page([news()]));

    renderAt('/noticias');

    expect(await screen.findByText('Torneo de fin de semana')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Generales/ }));

    expect(
      screen.getByText(/Todavía no hay noticias publicadas generales/),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Cargar más noticias' }),
    ).toBeNull();
  });

  it('explica el error y reintenta sin inventar noticias', async () => {
    api.fetchPublicNews.mockRejectedValue(
      new ApiError(503, { status: 503, code: 'UNAVAILABLE', message: 'x' }),
    );

    renderAt('/noticias');

    expect(
      await screen.findByText(
        /El servidor no respondió correctamente/,
        {},
        { timeout: 4000 },
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Todavía no hay noticias/)).toBeNull();

    api.fetchPublicNews.mockResolvedValue(page([news()]));
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Torneo de fin de semana')).toBeTruthy();
  });
});

describe('detalle público de noticias', () => {
  it('pinta el cuerpo real, la vigencia, el compartir y la meta', async () => {
    api.fetchPublicNewsItem.mockResolvedValue(
      news({ endsAt: '2030-12-31T05:00:00.000Z' }),
    );

    renderAt('/noticias/news-1');

    expect(
      await screen.findByRole('heading', { name: 'Torneo de fin de semana' }),
    ).toBeTruthy();
    expect(screen.getByText('Inscripciones abiertas en la sede.')).toBeTruthy();
    expect(screen.getByText('Cupos limitados.')).toBeTruthy();
    expect(screen.getByText(/Vigente hasta el/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copiar enlace' })).toBeTruthy();
    expect(document.title).toBe('Torneo de fin de semana | Global Sport');
    expect(api.fetchPublicNewsItem).toHaveBeenCalledWith('news-1');
  });

  it('avisa cuando la noticia no existe o ya no está publicada', async () => {
    api.fetchPublicNewsItem.mockRejectedValue(
      new ApiError(404, { status: 404, code: 'NEWS_NOT_FOUND', message: 'x' }),
    );

    renderAt('/noticias/no-existe');

    expect(
      await screen.findByRole('heading', { name: 'Esta noticia no está disponible' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Ver noticias publicadas' }).getAttribute('href'),
    ).toBe('/noticias');
  });

  it('distingue un fallo del servidor del 404 y ofrece reintentar', async () => {
    api.fetchPublicNewsItem.mockRejectedValue(
      new ApiError(500, { status: 500, code: 'ERROR', message: 'x' }),
    );

    renderAt('/noticias/news-1');

    expect(
      await screen.findByRole(
        'heading',
        { name: 'No pudimos cargar la noticia' },
        { timeout: 4000 },
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/no está disponible/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });
});
