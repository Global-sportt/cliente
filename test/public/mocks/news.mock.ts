import type { NewsItem } from '../../../src/api/news';

export function news(overrides: Partial<NewsItem> = {}): NewsItem {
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

export const makeNews = () => ({ establishmentId: null });

export const makeCases = () => ([
  news({ id: 'a', publishedAt: '2026-12-01T00:00:00.000Z' }),
  news({
    id: 'b',
    establishmentId: null,
    publishedAt: '2026-12-12T00:00:00.000Z',
  }),
  news({ id: 'c', publishedAt: '2026-12-11T00:00:00.000Z' }),
]);

export const makeLongInput = () => ('palabra '.repeat(40));

export const mockFormatNewsDate = '2026-12-10T10:00:00.000Z';

export const makeValidateNewsDraft = () => ({ title: 'Torneo', body: 'Contenido' });

export const makeValidateNewsDraft2 = () => ({ title: 'x', body: ' ' });

export const makeLongInput2 = () => ('a'.repeat(161));

export const mockTitle = 'Torneo';

export const makeLongInput3 = () => ('a'.repeat(5001));

export const sampleData = {
  general: 'general',
  venue: 'venue',
  all: 'all',
  textoConEspacios: '  Texto\n\ncon   espacios  ',
  newsSummaryValue: 40,
  news1: 'news 1',
  noEsFecha: 'no-es-fecha',
  body: 'ok',
} as const;
