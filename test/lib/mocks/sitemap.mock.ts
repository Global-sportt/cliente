export const mockCatalogSitemapUrls = 'https://globalsport.co/';

export const makeCatalogSitemapUrls = () => ({
  cities: [
    { slug: 'bogota', name: 'Bogotá' },
    { slug: '', name: 'Inválida' },
  ],
  sports: [{ slug: 'futbol', name: 'Fútbol' }],
});

export const mockCatalogSitemapUrls2 = 'https://globalsport.co';

export const makeVenueSitemapUrls = () => ([
  { slug: 'sede-norte' },
  { slug: 'sede-norte' },
  { slug: ' ' },
  { slug: 'sede sur' },
]);

export const makeCatalogSitemapInput = () => ({
  filters: {
    cities: [{ slug: 'bogota', name: 'Bogotá' }],
    sports: [{ slug: 'futbol', name: 'Fútbol' }],
  },
  venues: [{ slug: 'sede-norte' }, { slug: 'sede-norte' }],
});

export const makeDedupeSitemapUrls = () => ([
  { loc: 'https://x/a', changefreq: 'daily' as const, priority: '0.9' },
  { loc: 'https://x/a', changefreq: 'weekly' as const, priority: '0.5' },
]);

export const makeSitemapXmlInput = () => ([
  {
    loc: 'https://globalsport.co/sedes?city=a&sport=b',
    changefreq: 'daily' as const,
    priority: '0.9',
  },
]);

export const mockRenderRobotsTxt = 'https://globalsport.co/sitemap.xml';
