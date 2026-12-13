import type { PublicCatalogFilters } from '../api/geo';
import { cityPath, sportPath, venuePath } from './geo';

export interface SitemapUrl {
  loc: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

/**
 * Rutas fijas del catálogo que siempre existen en el enrutador. Las
 * publicaciones (`/noticias`, `/convocatorias`) comparten el sitemap: son
 * páginas públicas indexables aunque su contenido dependa del feed de la API.
 */
export const SITEMAP_STATIC_URLS: ReadonlyArray<
  Omit<SitemapUrl, 'loc'> & { path: string }
> = [
  { path: '/sedes', changefreq: 'daily', priority: '0.9' },
  { path: '/eventos-publicos', changefreq: 'daily', priority: '0.8' },
  { path: '/noticias', changefreq: 'daily', priority: '0.8' },
  { path: '/convocatorias', changefreq: 'daily', priority: '0.8' },
  { path: '/mapa-del-sitio', changefreq: 'weekly', priority: '0.5' },
];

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
 * URLs del catálogo: hub, mapa del sitio, ciudades y deportes que el API
 * publica. Sin facetas solo se publican las rutas fijas, para no inventar
 * ciudades ni deportes que responderían a una página vacía.
 */
export function catalogSitemapUrls(
  baseUrl: string,
  filters: PublicCatalogFilters | null | undefined,
): SitemapUrl[] {
  const urls: SitemapUrl[] = SITEMAP_STATIC_URLS.map((entry) => ({
    loc: absolute(baseUrl, entry.path),
    changefreq: entry.changefreq,
    priority: entry.priority,
  }));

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

/**
 * Fichas públicas de las sedes del catálogo real. Un slug vacío o repetido no
 * se publica dos veces.
 */
export function venueSitemapUrls(
  baseUrl: string,
  venues: ReadonlyArray<{ slug: string }> | null | undefined,
): SitemapUrl[] {
  const urls: SitemapUrl[] = [];
  const seen = new Set<string>();

  for (const venue of venues ?? []) {
    const slug = venue.slug?.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    urls.push({
      loc: absolute(baseUrl, venuePath(slug)),
      changefreq: 'weekly',
      priority: '0.8',
    });
  }

  return urls;
}

/** Une las listas sin repetir `loc` (el primero encontrado manda). */
export function dedupeSitemapUrls(urls: SitemapUrl[]): SitemapUrl[] {
  const seen = new Set<string>();
  return urls.filter((url) => {
    if (seen.has(url.loc)) return false;
    seen.add(url.loc);
    return true;
  });
}

/** Sitemap completo del catálogo: rutas fijas + facetas + fichas reales. */
export function buildCatalogSitemap(
  baseUrl: string,
  input: {
    filters?: PublicCatalogFilters | null;
    venues?: ReadonlyArray<{ slug: string }> | null;
  },
): SitemapUrl[] {
  return dedupeSitemapUrls([
    ...catalogSitemapUrls(baseUrl, input.filters),
    ...venueSitemapUrls(baseUrl, input.venues),
  ]);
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

export function renderRobotsTxt(sitemapUrl: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /panel',
    'Disallow: /cuenta',
    'Disallow: /pagar/',
    '',
    `Sitemap: ${sitemapUrl}`,
    '',
  ].join('\n');
}
