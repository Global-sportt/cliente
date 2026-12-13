import type { PublicCatalogFilters } from '../api/geo';
import { cityPath, sportPath } from './geo';

export interface SitemapUrl {
  loc: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function absolute(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}${path}`;
}

/**
 * URLs del catálogo: hub, ciudades y deportes conocidos. Sin filtros solo se
 * publica el hub, para no inventar rutas que responderían 404.
 */
export function catalogSitemapUrls(
  baseUrl: string,
  filters: PublicCatalogFilters | null | undefined,
): SitemapUrl[] {
  const urls: SitemapUrl[] = [
    {
      loc: absolute(baseUrl, '/sedes'),
      changefreq: 'daily',
      priority: '0.9',
    },
  ];

  for (const city of filters?.cities ?? []) {
    if (!city.slug) continue;
    urls.push({
      loc: absolute(baseUrl, cityPath(city.slug)),
      changefreq: 'weekly',
      priority: '0.7',
    });
  }

  for (const sport of filters?.sports ?? []) {
    if (!sport.slug) continue;
    urls.push({
      loc: absolute(baseUrl, sportPath(sport.slug)),
      changefreq: 'weekly',
      priority: '0.6',
    });
  }

  return urls;
}

export function renderSitemapXml(urls: SitemapUrl[]): string {
  const entries = urls
    .map(
      (url) =>
        `  <url>\n    <loc>${escapeXml(url.loc)}</loc>\n    <changefreq>${url.changefreq}</changefreq>\n    <priority>${url.priority}</priority>\n  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}
