import { describe, expect, it } from 'vitest';
import type { NewsItem } from '../api/news';
import {
  filterNewsByScope,
  formatNewsDate,
  newsHref,
  newsScopeLabel,
  newsScopeOf,
  newsSummary,
  toNewsSummary,
  validateNewsDraft,
} from './news';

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

describe('noticias públicas', () => {
  it('deriva el alcance del establishmentId, que es lo único que envía el API', () => {
    expect(newsScopeOf(news())).toBe('venue');
    expect(newsScopeOf(news({ establishmentId: null }))).toBe('general');
    expect(newsScopeLabel('general')).toBe('General');
    expect(newsScopeLabel('venue')).toBe('Sede');
  });

  it('filtra por alcance sin reordenar la página del servidor', () => {
    const items = [
      news({ id: 'a', publishedAt: '2026-12-01T00:00:00.000Z' }),
      news({
        id: 'b',
        establishmentId: null,
        publishedAt: '2026-12-12T00:00:00.000Z',
      }),
      news({ id: 'c', publishedAt: '2026-12-11T00:00:00.000Z' }),
    ];

    expect(filterNewsByScope(items, 'all').map((item) => item.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(filterNewsByScope(items, 'general').map((item) => item.id)).toEqual([
      'b',
    ]);
    expect(filterNewsByScope(items, 'venue').map((item) => item.id)).toEqual([
      'a',
      'c',
    ]);
  });

  it('deriva el resumen del cuerpo real y lo recorta', () => {
    expect(newsSummary('  Texto\n\ncon   espacios  ')).toBe('Texto con espacios');

    const long = `${'palabra '.repeat(40)}final`;
    const summary = newsSummary(long, 40);
    expect(summary.endsWith('…')).toBe(true);
    expect(summary.length).toBeLessThanOrEqual(41);
  });

  it('construye enlaces, fechas y el resumen que consume la landing', () => {
    expect(newsHref('news 1')).toBe('/noticias/news%201');
    expect(formatNewsDate('no-es-fecha')).toBe('');
    expect(formatNewsDate('2026-12-10T10:00:00.000Z')).toMatch(/2026/);

    const summary = toNewsSummary(news());
    expect(summary.href).toBe('/noticias/news-1');
    expect(summary.summary).toBe('Inscripciones abiertas en la sede.');
    expect(summary.scope).toBe('venue');
    expect(summary.publishedAt).toBe('2026-12-10T10:00:00.000Z');
    expect(summary).not.toHaveProperty('category');
    expect(summary).not.toHaveProperty('imageUrl');
  });
});

describe('validación del formulario de noticias', () => {
  it('acepta un borrador con título y cuerpo, sin vigencia', () => {
    expect(validateNewsDraft({ title: 'Torneo', body: 'Contenido' })).toEqual({});
  });

  it('exige los mismos mínimos y máximos que el API', () => {
    expect(validateNewsDraft({ title: 'x', body: ' ' })).toEqual({
      title: expect.stringContaining('al menos 3'),
      body: expect.stringContaining('Escribe el contenido'),
    });
    expect(validateNewsDraft({ title: 'a'.repeat(161), body: 'ok' })).toEqual({
      title: expect.stringContaining('160'),
    });
    expect(validateNewsDraft({ title: 'Torneo', body: 'a'.repeat(5001) })).toEqual({
      body: expect.stringContaining('5000'),
    });
  });
});
