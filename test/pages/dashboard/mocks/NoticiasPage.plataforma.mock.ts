import type { NewsItem } from '../../../../src/api/news';

const generalNews: NewsItem = {
  id: 'news-general-1',
  establishmentId: null,
  title: 'Nueva temporada del portal',
  body: 'Arranca la temporada en todas las sedes.',
  publishedAt: '2026-12-01T10:00:00.000Z',
  endsAt: null,
};

export const makeHttp200Items = () => ({ status: 200, data: { items: [generalNews], nextCursor: null, hasMore: false } });

export const mockId = 'news-general-2';

export const mockPublishedAt = '2026-12-13T10:00:00.000Z';

export const makeNotFoundError = () => ({ status: 404, data: { code: 'NOT_FOUND' as const } });

export const makeTituloInput = () => ({
  target: { value: 'Aviso de plataforma' },
});

export const makeContenidoInput = () => ({
  target: { value: 'Texto para todo el portal' },
});

export const mockEstablishmentId = 'est-1';

export const makeTituloInput2 = () => ({
  target: { value: 'Aviso pese al plan' },
});

export const makeContenidoInput2 = () => ({
  target: { value: 'La plataforma no depende del plan de la sede.' },
});
