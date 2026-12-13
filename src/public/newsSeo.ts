import { useEffect } from 'react';
import type { NewsItem } from '../mocks/ownerContent';
import { newsHref, newsSummary } from './news';

/**
 * SEO de las páginas públicas de noticias.
 *
 * Es una SPA: estas etiquetas se aplican en el cliente. Sirven para
 * navegación, compartir y rastreadores que ejecutan JavaScript; para
 * indexación fiable hace falta prerender/SSR en el despliegue. No se agrega
 * ningún dato que la noticia no traiga.
 */
export type PageMetaType = 'website' | 'article';

export interface PageMeta {
  title: string;
  description: string;
  canonicalPath: string;
  type: PageMetaType;
  imageUrl?: string | null;
  publishedAt?: string;
  modifiedAt?: string;
  section?: string;
  jsonLd?: Record<string, unknown>;
}

export interface NewsMetaOptions {
  /** Origen absoluto, p. ej. `https://globalsport.co`. */
  origin?: string;
}

const DESCRIPTION_LIMIT = 155;
const SITE_NAME = 'Global Sport';

export function newsListMeta(): PageMeta {
  return {
    title: 'Noticias | Global Sport',
    description:
      'Noticias publicadas por las sedes de Global Sport: novedades, eventos y avisos.',
    canonicalPath: '/noticias',
    type: 'website',
  };
}

export function convocatoriasMeta(): PageMeta {
  return {
    title: 'Convocatorias | Global Sport',
    description:
      'Convocatorias abiertas de las sedes de Global Sport: únete hasta completar los cupos.',
    canonicalPath: '/convocatorias',
    type: 'website',
  };
}

export function newsMeta(item: NewsItem, options: NewsMetaOptions = {}): PageMeta {
  const description = newsSummary(item.body, DESCRIPTION_LIMIT);
  const canonicalPath = newsHref(item.id);
  const origin = options.origin?.replace(/\/+$/, '');
  const url = origin ? `${origin}${canonicalPath}` : canonicalPath;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: item.title,
    datePublished: item.createdAt,
    dateModified: item.updatedAt,
    articleSection: item.category,
    inLanguage: 'es-CO',
    url,
    publisher: { '@type': 'Organization', name: SITE_NAME },
  };
  if (description) jsonLd.description = description;
  if (item.imageUrl) jsonLd.image = [item.imageUrl];

  return {
    title: `${item.title} | ${SITE_NAME}`,
    description,
    canonicalPath,
    type: 'article',
    imageUrl: item.imageUrl,
    publishedAt: item.createdAt,
    modifiedAt: item.updatedAt,
    section: item.category,
    jsonLd,
  };
}

interface ManagedTag {
  element: Element;
  attribute: 'content' | 'href';
  previous: string | null;
  created: boolean;
}

function upsertMeta(
  doc: Document,
  selector: string,
  create: () => Element,
  attribute: 'content' | 'href',
  value: string,
  managed: ManagedTag[],
): void {
  const existing = doc.head.querySelector(selector);
  if (existing) {
    managed.push({
      element: existing,
      attribute,
      previous: existing.getAttribute(attribute),
      created: false,
    });
    existing.setAttribute(attribute, value);
    return;
  }

  const element = create();
  element.setAttribute('data-page-meta', 'true');
  element.setAttribute(attribute, value);
  doc.head.appendChild(element);
  managed.push({ element, attribute, previous: null, created: true });
}

function metaElement(doc: Document, attr: 'name' | 'property', key: string): Element {
  const element = doc.createElement('meta');
  element.setAttribute(attr, key);
  return element;
}

/** Aplica las etiquetas y devuelve la limpieza que restaura el documento. */
export function applyPageMeta(meta: PageMeta | null, doc: Document = document): () => void {
  if (!meta) return () => {};

  const managed: ManagedTag[] = [];
  const previousTitle = doc.title;

  doc.title = meta.title;
  upsertMeta(
    doc,
    'meta[name="description"]',
    () => metaElement(doc, 'name', 'description'),
    'content',
    meta.description,
    managed,
  );
  upsertMeta(
    doc,
    'link[rel="canonical"]',
    () => {
      const link = doc.createElement('link');
      link.setAttribute('rel', 'canonical');
      return link;
    },
    'href',
    meta.canonicalPath,
    managed,
  );

  const properties: Array<[string, string]> = [
    ['og:title', meta.title],
    ['og:description', meta.description],
    ['og:type', meta.type],
    ['og:url', meta.canonicalPath],
    ['og:site_name', SITE_NAME],
    ['twitter:card', meta.imageUrl ? 'summary_large_image' : 'summary'],
    ['twitter:title', meta.title],
    ['twitter:description', meta.description],
  ];
  if (meta.imageUrl) properties.push(['og:image', meta.imageUrl]);
  if (meta.publishedAt) properties.push(['article:published_time', meta.publishedAt]);
  if (meta.modifiedAt) properties.push(['article:modified_time', meta.modifiedAt]);
  if (meta.section) properties.push(['article:section', meta.section]);

  for (const [key, value] of properties) {
    upsertMeta(
      doc,
      `meta[property="${key}"], meta[name="${key}"]`,
      () => metaElement(doc, key.startsWith('twitter:') ? 'name' : 'property', key),
      'content',
      value,
      managed,
    );
  }

  let jsonLd: Element | null = null;
  let previousJsonLd: string | null = null;
  if (meta.jsonLd) {
    const existing = doc.head.querySelector('script#page-jsonld');
    if (existing) {
      jsonLd = existing;
      previousJsonLd = existing.textContent;
    } else {
      jsonLd = doc.createElement('script');
      jsonLd.id = 'page-jsonld';
      jsonLd.setAttribute('type', 'application/ld+json');
      jsonLd.setAttribute('data-page-meta', 'true');
      doc.head.appendChild(jsonLd);
    }
    jsonLd.textContent = JSON.stringify(meta.jsonLd);
  }

  return () => {
    for (const tag of managed) {
      if (tag.created) tag.element.remove();
      else if (tag.previous === null) tag.element.removeAttribute(tag.attribute);
      else tag.element.setAttribute(tag.attribute, tag.previous);
    }
    if (jsonLd) {
      if (previousJsonLd === null && jsonLd.getAttribute('data-page-meta')) jsonLd.remove();
      else if (jsonLd) jsonLd.textContent = previousJsonLd;
    }
    doc.title = previousTitle;
  };
}

export function usePageMeta(meta: PageMeta | null): void {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    return applyPageMeta(meta);
  }, [meta]);
}
