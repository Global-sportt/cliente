/** @vitest-environment jsdom */
import { item, makeNewsMeta, makeNewsMeta2 } from './mocks/newsSeo.mock';
import { afterEach, describe, expect, it } from 'vitest';

import { applyPageMeta, newsListMeta, newsMeta } from '../../src/public/newsSeo';

function metaContent(selector: string): string | null {
  return document.head.querySelector(selector)?.getAttribute('content') ?? null;
}

afterEach(() => {
  document.head.querySelectorAll('[data-page-meta]').forEach((node) => node.remove());
  document.title = '';
});

describe('SEO de noticias', () => {
  it('deriva la meta de la noticia sin inventar campos', () => {
    const meta = newsMeta(item, makeNewsMeta());

    expect(meta.title).toBe('Torneo de fin de semana | Global Sport');
    expect(meta.canonicalPath).toBe('/noticias/news-9');
    expect(meta.description).toContain('Inscripciones abiertas');
    expect(meta.type).toBe('article');

    const jsonLd = meta.jsonLd as Record<string, unknown>;
    expect(jsonLd['@type']).toBe('NewsArticle');
    expect(jsonLd.headline).toBe(item.title);
    expect(jsonLd.datePublished).toBe(item.publishedAt);
    expect(jsonLd.articleSection).toBe('Sede');
    expect(jsonLd.url).toBe('https://globalsport.co/noticias/news-9');
    expect(jsonLd.image).toBeUndefined();
    expect(jsonLd).not.toHaveProperty('author');
  });

  it('marca las generales como sección General', () => {
    const meta = newsMeta(makeNewsMeta2());
    const jsonLd = meta.jsonLd as Record<string, unknown>;
    expect(jsonLd.articleSection).toBe('General');
  });

  it('aplica las etiquetas y las restaura al desmontar', () => {
    const previousDescription =
      'Descubre, reserva y paga canchas deportivas en Colombia.';
    document.title = 'Global Sport';
    const description = document.createElement('meta');
    description.setAttribute('name', 'description');
    description.setAttribute('content', previousDescription);
    document.head.appendChild(description);

    const cleanup = applyPageMeta(newsMeta(item));

    expect(document.title).toBe('Torneo de fin de semana | Global Sport');
    expect(metaContent('meta[name="description"]')).toContain('Inscripciones');
    expect(
      document.head.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ).toBe('/noticias/news-9');
    expect(metaContent('meta[property="og:type"]')).toBe('article');
    expect(metaContent('meta[property="article:published_time"]')).toBe(
      item.publishedAt,
    );
    expect(
      document.head.querySelector('script#page-jsonld')?.textContent,
    ).toContain('NewsArticle');

    cleanup();

    expect(document.title).toBe('Global Sport');
    expect(metaContent('meta[name="description"]')).toBe(previousDescription);
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(metaContent('meta[property="og:type"]')).toBeNull();
    expect(document.head.querySelector('script#page-jsonld')).toBeNull();
  });

  it('el listado tiene su propia meta', () => {
    const meta = newsListMeta();
    expect(meta.canonicalPath).toBe('/noticias');
    expect(meta.title).toContain('Noticias');
  });
});
