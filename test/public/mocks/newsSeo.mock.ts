import type { NewsItem } from '../../../src/api/news';

export const item: NewsItem = {
  id: 'news-9',
  establishmentId: 'est-1',
  title: 'Torneo de fin de semana',
  body: 'Inscripciones abiertas en la sede para el torneo de fútbol 5.',
  publishedAt: '2026-12-10T10:00:00.000Z',
  endsAt: null,
};

export const makeNewsMeta = () => ({ origin: 'https://globalsport.co/' });

export const makeNewsMeta2 = () => ({ ...item, establishmentId: null });
