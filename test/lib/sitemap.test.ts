import {
  mockCatalogSitemapUrls,
  makeCatalogSitemapUrls,
  mockCatalogSitemapUrls2,
  makeVenueSitemapUrls,
  makeCatalogSitemapInput,
  makeDedupeSitemapUrls,
  makeSitemapXmlInput,
  mockRenderRobotsTxt,
} from './mocks/sitemap.mock';
import { describe, expect, it } from 'vitest';
import {
  buildCatalogSitemap,
  catalogSitemapUrls,
  dedupeSitemapUrls,
  renderRobotsTxt,
  renderSitemapXml,
  venueSitemapUrls,
} from '../../src/lib/sitemap';

describe('catalogSitemapUrls', () => {
  it('publica el hub, el mapa del sitio, ciudades y deportes del servicio', () => {
    expect(
      catalogSitemapUrls(mockCatalogSitemapUrls, makeCatalogSitemapUrls()),
    ).toEqual([
      {
        loc: 'https://globalsport.co/sedes',
        changefreq: 'daily',
        priority: '0.9',
      },
      {
        loc: 'https://globalsport.co/eventos-publicos',
        changefreq: 'daily',
        priority: '0.8',
      },
      {
        loc: 'https://globalsport.co/noticias',
        changefreq: 'daily',
        priority: '0.8',
      },
      {
        loc: 'https://globalsport.co/convocatorias',
        changefreq: 'daily',
        priority: '0.8',
      },
      {
        loc: 'https://globalsport.co/mapa-del-sitio',
        changefreq: 'weekly',
        priority: '0.5',
      },
      {
        loc: 'https://globalsport.co/sedes/ciudad/bogota',
        changefreq: 'weekly',
        priority: '0.7',
      },
      {
        loc: 'https://globalsport.co/sedes/deporte/futbol',
        changefreq: 'weekly',
        priority: '0.6',
      },
    ]);
  });

  it('sin facetas publica solo las rutas fijas', () => {
    expect(catalogSitemapUrls(mockCatalogSitemapUrls2, null)).toHaveLength(5);
    expect(
      catalogSitemapUrls(mockCatalogSitemapUrls2, { cities: [], sports: [] }),
    ).toHaveLength(5);
  });
});

describe('venueSitemapUrls', () => {
  it('publica las fichas reales y descarta slugs vacíos o repetidos', () => {
    expect(
      venueSitemapUrls(mockCatalogSitemapUrls2, makeVenueSitemapUrls()),
    ).toEqual([
      {
        loc: 'https://globalsport.co/sedes/sede-norte',
        changefreq: 'weekly',
        priority: '0.8',
      },
      {
        loc: 'https://globalsport.co/sedes/sede%20sur',
        changefreq: 'weekly',
        priority: '0.8',
      },
    ]);
  });

  it('sin sedes devuelve una lista vacía', () => {
    expect(venueSitemapUrls(mockCatalogSitemapUrls2, null)).toEqual([]);
  });
});

describe('buildCatalogSitemap', () => {
  it('une facetas y fichas sin repetir URLs', () => {
    const urls = buildCatalogSitemap(mockCatalogSitemapUrls2, makeCatalogSitemapInput());

    expect(urls.map((url) => url.loc)).toEqual([
      'https://globalsport.co/sedes',
      'https://globalsport.co/eventos-publicos',
      'https://globalsport.co/noticias',
      'https://globalsport.co/convocatorias',
      'https://globalsport.co/mapa-del-sitio',
      'https://globalsport.co/sedes/ciudad/bogota',
      'https://globalsport.co/sedes/deporte/futbol',
      'https://globalsport.co/sedes/sede-norte',
    ]);
    expect(new Set(urls.map((url) => url.loc)).size).toBe(urls.length);
  });

  it('dedupeSitemapUrls conserva el primer registro de cada URL', () => {
    expect(
      dedupeSitemapUrls(makeDedupeSitemapUrls()),
    ).toEqual([{ loc: 'https://x/a', changefreq: 'daily', priority: '0.9' }]);
  });
});

describe('renderSitemapXml', () => {
  it('escapa URLs y declara el namespace', () => {
    const xml = renderSitemapXml(makeSitemapXmlInput());

    expect(xml).toContain(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    );
    expect(xml).toContain(
      '<loc>https://globalsport.co/sedes?city=a&amp;sport=b</loc>',
    );
    expect(xml).toContain('<changefreq>daily</changefreq>');
  });
});

describe('renderRobotsTxt', () => {
  it('bloquea el panel, la cuenta y el pago, y anuncia el sitemap', () => {
    const robots = renderRobotsTxt(mockRenderRobotsTxt);

    expect(robots).toContain('User-agent: *');
    expect(robots).toContain('Disallow: /panel');
    expect(robots).toContain('Disallow: /pagar/');
    expect(robots).toContain('Sitemap: https://globalsport.co/sitemap.xml');
  });
});
