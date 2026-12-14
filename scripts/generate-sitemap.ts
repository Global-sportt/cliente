/**
 * Genera `dist/sitemap.xml` y `dist/robots.txt` a partir del catálogo público
 * real (`GET /public/establishments` y `/public/establishments/filters`).
 *
 * Reglas:
 * - Solo se publican ciudades, deportes y sedes que el API devuelve. Si el API
 *   no responde, el sitemap queda con las rutas fijas: nunca se inventan
 *   ciudades ni slugs.
 * - El recorrido está acotado (`MAX_PAGES`), así que un catálogo enorme no
 *   bloquea el build.
 * - Un fallo de red no rompe el build: se informa por stdout y se emite el
 *   sitemap mínimo.
 *
 * Uso: `npm run sitemap` (lo invoca `npm run build` después de `vite build`).
 * Variables: `SITEMAP_SITE_URL`, `SITEMAP_API_URL` (o `VITE_API_BASE_URL`).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { PublicCatalogFilters } from '../src/api/geo';
import {
  buildCatalogSitemap,
  renderRobotsTxt,
  renderSitemapXml,
} from '../src/lib/sitemap';

const SITE_URL = (process.env.SITEMAP_SITE_URL ?? 'https://globalsport.co').replace(
  /\/+$/,
  '',
);
const API_URL = (process.env.SITEMAP_API_URL ?? process.env.VITE_API_BASE_URL ?? '')
  .trim()
  .replace(/\/+$/, '');
const PAGE_SIZE = 48;
const MAX_PAGES = 40;
const OUT_DIR = resolve(process.cwd(), 'dist');

interface VenuePage {
  items?: Array<{ slug?: unknown }>;
  page?: number;
  totalPages?: number;
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText} en ${url}`);
  }
  return (await response.json()) as T;
}

async function loadFilters(): Promise<PublicCatalogFilters | null> {
  try {
    return await getJson<PublicCatalogFilters>(
      `${API_URL}/public/establishments/filters`,
    );
  } catch (error) {
    console.warn(`[sitemap] facetas no disponibles: ${String(error)}`);
    return null;
  }
}

async function loadVenueSlugs(): Promise<{ slug: string }[]> {
  const venues: { slug: string }[] = [];

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    let payload: VenuePage;
    try {
      payload = await getJson<VenuePage>(
        `${API_URL}/public/establishments?page=${page}&pageSize=${PAGE_SIZE}`,
      );
    } catch (error) {
      console.warn(`[sitemap] catálogo detenido en la página ${page}: ${String(error)}`);
      break;
    }

    const items = Array.isArray(payload.items) ? payload.items : [];
    for (const item of items) {
      if (typeof item?.slug === 'string' && item.slug) {
        venues.push({ slug: item.slug });
      }
    }

    const totalPages =
      typeof payload.totalPages === 'number' && payload.totalPages > 0
        ? payload.totalPages
        : page;
    if (items.length === 0 || page >= totalPages) break;
  }

  return venues;
}

async function main(): Promise<void> {
  const filters = API_URL ? await loadFilters() : null;
  const venues = API_URL ? await loadVenueSlugs() : [];
  const urls = buildCatalogSitemap(SITE_URL, { filters, venues });

  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(resolve(OUT_DIR, 'sitemap.xml'), renderSitemapXml(urls), 'utf8');
  await writeFile(
    resolve(OUT_DIR, 'robots.txt'),
    renderRobotsTxt(`${SITE_URL}/sitemap.xml`),
    'utf8',
  );

  const cities = filters?.cities?.length ?? 0;
  const sports = filters?.sports?.length ?? 0;
  const origin = API_URL || '(sin API: solo rutas fijas)';
  console.log(
    `[sitemap] ${urls.length} URLs publicadas (${cities} ciudades, ${sports} deportes, ${venues.length} sedes leídas) desde ${origin}`,
  );
  console.log(`[sitemap] escrito en ${OUT_DIR}/sitemap.xml y robots.txt (${SITE_URL})`);
}

main().catch((error) => {
  console.error(`[sitemap] no se pudo generar el sitemap: ${String(error)}`);
  process.exitCode = 1;
});
