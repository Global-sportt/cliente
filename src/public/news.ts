import type { NewsItem } from '../api/news';

export type { NewsItem } from '../api/news';

/**
 * Contrato público de noticias para el portal y para la landing.
 *
 * La landing de otro repositorio consume `NewsSpotlight` y este resumen; no
 * necesita conocer el cliente HTTP. El alcance no es un campo del API: se
 * deriva de `establishmentId` (`null` = noticia general).
 */
export const PUBLIC_NEWS_ROOT = '/noticias';

/** Alcance de una noticia: una sede concreta o todo el portal. */
export type NewsScope = 'venue' | 'general';

export type NewsScopeFilter = NewsScope | 'all';

export function newsHref(newsId: string): string {
  return `${PUBLIC_NEWS_ROOT}/${encodeURIComponent(newsId)}`;
}

export function newsScopeOf(item: Pick<NewsItem, 'establishmentId'>): NewsScope {
  return item.establishmentId ? 'venue' : 'general';
}

export function newsScopeLabel(scope: NewsScope): string {
  return scope === 'general' ? 'General' : 'Sede';
}

/** Filtra por alcance sin inventar noticias ni reordenar la página del API. */
export function filterNewsByScope(
  items: readonly NewsItem[],
  scope: NewsScopeFilter,
): NewsItem[] {
  if (scope === 'all') return [...items];
  return items.filter((item) => newsScopeOf(item) === scope);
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

export interface NewsSummary {
  id: string;
  title: string;
  summary: string;
  scope: NewsScope;
  publishedAt: string;
  href: string;
}

/** Proyección mínima que consume `NewsSpotlight` (también desde la landing). */
export function toNewsSummary(item: NewsItem): NewsSummary {
  return {
    id: item.id,
    title: item.title,
    summary: newsSummary(item.body),
    scope: newsScopeOf(item),
    publishedAt: item.publishedAt,
    href: newsHref(item.id),
  };
}

/** Límites de `CreateNewsDto` en el API. */
export const NEWS_TITLE_MIN = 3;
export const NEWS_TITLE_MAX = 160;
export const NEWS_BODY_MAX = 5000;

export interface NewsDraft {
  title: string;
  body: string;
}

/**
 * Validación del formulario, con los mismos límites que el API. No exige
 * categoría, imagen ni vigencia: esos campos no existen en el contrato.
 */
export function validateNewsDraft(draft: NewsDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = draft.title.trim();
  const body = draft.body.trim();

  if (title.length < NEWS_TITLE_MIN) {
    errors.title = `Escribe un título de al menos ${NEWS_TITLE_MIN} caracteres.`;
  } else if (title.length > NEWS_TITLE_MAX) {
    errors.title = `El título no puede superar ${NEWS_TITLE_MAX} caracteres.`;
  }

  if (body.length < 1) {
    errors.body = 'Escribe el contenido de la noticia.';
  } else if (body.length > NEWS_BODY_MAX) {
    errors.body = `El contenido no puede superar ${NEWS_BODY_MAX} caracteres.`;
  }

  return errors;
}
