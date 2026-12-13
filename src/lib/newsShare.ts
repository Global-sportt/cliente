import type { NewsItem } from '../mocks/ownerContent';
import { newsHref, newsSummary } from '../public/news';

/** Texto y URL de compartir de una noticia. No inventa datos: usa los reales. */
export function buildNewsShareText(item: Pick<NewsItem, 'title' | 'body'>): string {
  return `${item.title} — ${newsSummary(item.body, 120)}`;
}

export function buildNewsWhatsAppUrl(
  title: string,
  body: string,
  absoluteUrl: string,
): string {
  const text = `${buildNewsShareText({ title, body })} ${absoluteUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function absoluteNewsUrl(newsId: string, origin?: string): string {
  const path = newsHref(newsId);
  if (!origin) return path;
  return `${origin.replace(/\/+$/, '')}${path}`;
}

/** Copia al portapapeles si el navegador lo permite; informa si falló. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
