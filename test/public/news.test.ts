import {
  sampleData,
  news,
  makeNews,
  makeCases,
  makeLongInput,
  mockFormatNewsDate,
  makeValidateNewsDraft,
  makeValidateNewsDraft2,
  makeLongInput2,
  mockTitle,
  makeLongInput3,
} from './mocks/news.mock';
import { describe, expect, it } from 'vitest';

import {
  filterNewsByScope,
  formatNewsDate,
  newsHref,
  newsScopeLabel,
  newsScopeOf,
  newsSummary,
  toNewsSummary,
  validateNewsDraft,
} from '../../src/public/news';

describe('noticias públicas', () => {
  it('deriva el alcance del establishmentId, que es lo único que envía el API', () => {
    expect(newsScopeOf(news())).toBe('venue');
    expect(newsScopeOf(news(makeNews()))).toBe('general');
    expect(newsScopeLabel(sampleData.general)).toBe('General');
    expect(newsScopeLabel(sampleData.venue)).toBe('Sede');
  });

  it('filtra por alcance sin reordenar la página del servidor', () => {
    const items = makeCases();

    expect(filterNewsByScope(items, sampleData.all).map((item) => item.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(filterNewsByScope(items, sampleData.general).map((item) => item.id)).toEqual([
      'b',
    ]);
    expect(filterNewsByScope(items, sampleData.venue).map((item) => item.id)).toEqual([
      'a',
      'c',
    ]);
  });

  it('deriva el resumen del cuerpo real y lo recorta', () => {
    expect(newsSummary(sampleData.textoConEspacios)).toBe('Texto con espacios');

    const long = `${makeLongInput()}final`;
    const summary = newsSummary(long, sampleData.newsSummaryValue);
    expect(summary.endsWith('…')).toBe(true);
    expect(summary.length).toBeLessThanOrEqual(41);
  });

  it('construye enlaces, fechas y el resumen que consume la landing', () => {
    expect(newsHref(sampleData.news1)).toBe('/noticias/news%201');
    expect(formatNewsDate(sampleData.noEsFecha)).toBe('');
    expect(formatNewsDate(mockFormatNewsDate)).toMatch(/2026/);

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
    expect(validateNewsDraft(makeValidateNewsDraft())).toEqual({});
  });

  it('exige los mismos mínimos y máximos que el API', () => {
    expect(validateNewsDraft(makeValidateNewsDraft2())).toEqual({
      title: expect.stringContaining('al menos 3'),
      body: expect.stringContaining('Escribe el contenido'),
    });
    expect(validateNewsDraft({ title: makeLongInput2(), body: sampleData.body })).toEqual({
      title: expect.stringContaining('160'),
    });
    expect(validateNewsDraft({ title: mockTitle, body: makeLongInput3() })).toEqual({
      body: expect.stringContaining('5000'),
    });
  });
});
