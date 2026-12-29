import type { NewsItem, NewsPage } from '../../../src/api/news';

export function page(items: NewsItem[], extra: Partial<NewsPage> = {}): NewsPage {
  return { items, nextCursor: null, hasMore: false, ...extra };
}

export function news(overrides: Partial<NewsItem> = {}): NewsItem {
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

export const mockRenderAt = '/noticias';

export const makePage = () => ([
  news(),
  news({
    id: 'news-2',
    establishmentId: null,
    title: 'Aviso para todas las sedes',
  }),
]);

export const makePage2 = () => ({ hasMore: true, nextCursor: 'c-2' });

export const makePage3 = () => ([news({ id: 'news-3', title: 'Segunda página' })]);

export const makePage4 = () => ([
  news({
    id: 'news-2',
    establishmentId: null,
    title: 'Aviso general de la segunda página',
  }),
]);

export const makeUnavailableError = () => ({ status: 503, code: 'UNAVAILABLE' as const, message: 'x' });

export const makeNews = () => ({ endsAt: '2030-12-31T05:00:00.000Z' });

export const mockRenderAt2 = '/noticias/news-1';

export const makeNewsNotFoundError = () => ({ status: 404, code: 'NEWS_NOT_FOUND' as const, message: 'x' });

export const mockRenderAt3 = '/noticias/no-existe';

export const makeErrorError = () => ({ status: 500, code: 'ERROR' as const, message: 'x' });
