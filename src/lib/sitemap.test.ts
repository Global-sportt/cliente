import { describe, expect, it } from 'vitest';
import { catalogSitemapUrls, renderSitemapXml } from './sitemap';

describe('catalogSitemapUrls', () => {
  it('publica el hub y las rutas de ciudad/deporte del servicio', () => {
    expect(
      catalogSitemapUrls('https://globalsport.co/', {
        cities: [
          { slug: 'bogota', name: 'Bogotá' },
          { slug: '', name: 'Inválida' },
        ],
        sports: [{ slug: 'futbol', name: 'Fútbol' }],
      }),
    ).toEqual([
      {
        loc: 'https://globalsport.co/sedes',
        changefreq: 'daily',
        priority: '0.9',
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

  it('sin filtros solo publica el hub', () => {
    expect(catalogSitemapUrls('https://globalsport.co', null)).toHaveLength(1);
  });
});

describe('renderSitemapXml', () => {
  it('escapa URLs y declara el namespace', () => {
    const xml = renderSitemapXml([
      {
        loc: 'https://globalsport.co/sedes?city=a&sport=b',
        changefreq: 'daily',
        priority: '0.9',
      },
    ]);

    expect(xml).toContain(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    );
    expect(xml).toContain(
      '<loc>https://globalsport.co/sedes?city=a&amp;sport=b</loc>',
    );
    expect(xml).toContain('<changefreq>daily</changefreq>');
  });
});
