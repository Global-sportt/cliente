import { describe, expect, it } from 'vitest';
import type { NewsItem } from '../mocks/ownerContent';
import {
  formatNewsDate,
  isPublicNews,
  newsHref,
  newsScopeLabel,
  newsSummary,
  selectPublicNews,
  toNewsSummary,
} from './news';

function news(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: 'news-1',
    establishmentId: 'est-1',
    scope: 'venue',
    title: 'Torneo de fin de semana',
    category: 'Eventos',
    body: 'Inscripciones abiertas en la sede.',
    imageUrl: null,
    endsAt: '2026-12-20',
    status: 'active',
    demo: false,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

describe('noticias públicas', () => {
  it('oculta demo, inactivas y vencidas', () => {
    const today = '2026-12-15';

    expect(isPublicNews(news(), today)).toBe(true);
    expect(isPublicNews(news({ demo: true }), today)).toBe(false);
    expect(isPublicNews(news({ status: 'inactive' }), today)).toBe(false);
    expect(isPublicNews(news({ endsAt: '2026-12-14' }), today)).toBe(false);
  });

  it('incluye generales y filtra por sede sin inventar otras', () => {
    const today = '2026-12-15';
    const items = [
      news({ id: 'a', createdAt: '2026-12-01T00:00:00.000Z' }),
      news({
        id: 'b',
        scope: 'general',
        establishmentId: null,
        createdAt: '2026-12-12T00:00:00.000Z',
      }),
      news({ id: 'c', establishmentId: 'est-2' }),
      news({ id: 'd', demo: true }),
    ];

    expect(selectPublicNews(items, { today }).map((item) => item.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
    expect(
      selectPublicNews(items, { today, establishmentId: 'est-1' }).map(
        (item) => item.id,
      ),
    ).toEqual(['b', 'a']);
    expect(
      selectPublicNews(items, { today, scope: 'general' }).map((item) => item.id),
    ).toEqual(['b']);
    expect(selectPublicNews(items, { today, limit: 1 }).map((item) => item.id)).toEqual([
      'b',
    ]);
  });

  it('deriva el resumen del cuerpo real y lo recorta', () => {
    expect(newsSummary('  Texto\n\ncon   espacios  ')).toBe('Texto con espacios');

    const long = `${'palabra '.repeat(40)}final`;
    const summary = newsSummary(long, 40);
    expect(summary.endsWith('…')).toBe(true);
    expect(summary.length).toBeLessThanOrEqual(41);
  });

  it('construye enlaces, etiquetas y fechas', () => {
    expect(newsHref('news 1')).toBe('/noticias/news%201');
    expect(newsScopeLabel('general')).toBe('General');
    expect(newsScopeLabel('venue')).toBe('Sede');
    expect(formatNewsDate('no-es-fecha')).toBe('');
    expect(formatNewsDate('2026-12-10T10:00:00.000Z')).toMatch(/2026/);

    const summary = toNewsSummary(news());
    expect(summary.href).toBe('/noticias/news-1');
    expect(summary.summary).toBe('Inscripciones abiertas en la sede.');
  });
});
