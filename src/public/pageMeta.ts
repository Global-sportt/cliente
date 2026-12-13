import { useEffect } from 'react';

/**
 * Metadatos por página para el sitio público.
 *
 * Sin dependencias extra: se escribe `title`, la descripción, Open Graph y la
 * URL canónica sobre el documento y se restauran los valores base al desmontar,
 * para que las pantallas del portal no hereden el título de una página pública.
 */

export const BASE_TITLE = 'Global Sport';
export const BASE_DESCRIPTION = 'Descubre, reserva y paga canchas deportivas en Colombia.';

export interface PageMeta {
  title: string;
  description?: string;
  /** Ruta canónica relativa, p. ej. `/quienes-somos`. */
  path?: string;
}

interface Restorable {
  element: Element;
  previous: string | null;
  created: boolean;
}

function upsertMetaTag(attribute: 'name' | 'property', key: string, content: string): Restorable {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  const created = !tag;

  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }

  const previous = created ? null : tag.getAttribute('content');
  tag.setAttribute('content', content);
  return { element: tag, previous, created };
}

function upsertCanonical(href: string): Restorable {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const created = !link;

  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }

  const previous = created ? null : link.getAttribute('href');
  link.setAttribute('href', href);
  return { element: link, previous, created };
}

function restore({ element, previous, created }: Restorable): void {
  if (created) {
    element.remove();
    return;
  }
  if (previous === null) {
    element.removeAttribute('content');
  } else {
    element.setAttribute('content', previous);
  }
}

export function usePageMeta({ title, description, path }: PageMeta): void {
  useEffect(() => {
    const previousTitle = document.title;
    const meta = description ?? BASE_DESCRIPTION;

    const tags = [
      upsertMetaTag('name', 'description', meta),
      upsertMetaTag('property', 'og:title', title),
      upsertMetaTag('property', 'og:description', meta),
    ];
    const canonical = path ? upsertCanonical(`${window.location.origin}${path}`) : null;

    document.title = title;

    return () => {
      document.title = previousTitle || BASE_TITLE;
      tags.forEach(restore);
      if (canonical) {
        if (canonical.created) {
          canonical.element.remove();
        } else if (canonical.previous !== null) {
          canonical.element.setAttribute('href', canonical.previous);
        }
      }
    };
  }, [title, description, path]);
}
