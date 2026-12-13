import type { NewsItem, NewsScope } from '../mocks/ownerContent';

export type { NewsScope } from '../mocks/ownerContent';

/**
 * Contrato público de noticias para el portal y para la landing.
 *
 * La landing de otro repositorio consume `NewsSpotlight` y este resumen; no
 * necesita conocer el store ni la API. Los campos son los que la API deberá
 * devolver en `GET /news` (ver docs/publicaciones.md).
 */
export const PUBLIC_NEWS_ROOT = '/noticias';

export function newsHref(newsId: string): string {
  return `${PUBLIC_NEWS_ROOT}/${encodeURIComponent(newsId)}`;
}

export function newsScopeLabel(scope: NewsScope): string {
  return scope === 'general' ? 'General' : 'Sede';
}

/** Fecha larga en español para tarjetas y detalle. */
export function formatNewsDate(isoInstant: string): string {
  const date = new Date(isoInstant);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

/** `datetime` del elemento `<time>`; vacío si el origen no trae instante. */
export function newsDateTime(isoInstant: string): string | undefined {
  const date = new Date(isoInstant);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

const SUMMARY_LIMIT = 180;

/** Recorta el cuerpo real de la noticia; nunca agrega texto que no exista. */
export function newsSummary(body: string, limit = SUMMARY_LIMIT): string {
  const text = body.replace(/\s+/g, ' ').trim();
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function isPublicNews(item: NewsItem, today: string): boolean {
  return !item.demo && item.status === 'active' && item.endsAt >= today;
}

export interface PublicNewsFilter {
  scope?: NewsScope | 'all';
  establishmentId?: string | null;
  today: string;
  limit?: number;
}

/** Misma regla que la API: generales para todos, de sede solo la suya. */
export function selectPublicNews(
  items: readonly NewsItem[],
  filter: PublicNewsFilter,
): NewsItem[] {
  const scope = filter.scope ?? 'all';
  return items
    .filter((item) => isPublicNews(item, filter.today))
    .filter((item) => scope === 'all' || item.scope === scope)
    .filter(
      (item) =>
        item.scope === 'general' ||
        !filter.establishmentId ||
        item.establishmentId === filter.establishmentId,
    )
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, filter.limit ?? undefined);
}

export interface NewsSummary {
  id: string;
  title: string;
  summary: string;
  category: string;
  scope: NewsScope;
  publishedAt: string;
  imageUrl: string | null;
  href: string;
}

/** Proyección mínima que consume `NewsSpotlight` (también desde la landing). */
export function toNewsSummary(item: NewsItem): NewsSummary {
  return {
    id: item.id,
    title: item.title,
    summary: newsSummary(item.body),
    category: item.category,
    scope: item.scope,
    publishedAt: item.createdAt,
    imageUrl: item.imageUrl,
    href: newsHref(item.id),
  };
}
