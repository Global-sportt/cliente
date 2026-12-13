import { useEffect } from 'react';

export const SITE_NAME = 'Global Sport';
export const DEFAULT_DESCRIPTION =
  'Descubre, compara y reserva canchas deportivas en Colombia. Sedes, horarios, fotos y ubicación en un solo lugar.';

export interface PageMeta {
  title: string;
  description?: string;
  /** Ruta canónica, absoluta o relativa al origen actual. */
  canonicalPath?: string;
  /** Evita indexar páginas vacías o filtradas. */
  noindex?: boolean;
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://globalsport.co';
  return new URL(path.startsWith('/') ? path : `/${path}`, origin).toString();
}

function ensureMeta(name: string): HTMLMetaElement {
  const existing = document.head.querySelector<HTMLMetaElement>(
    `meta[name="${name}"]`,
  );
  if (existing) return existing;
  const meta = document.createElement('meta');
  meta.setAttribute('name', name);
  document.head.appendChild(meta);
  return meta;
}

function ensureProperty(property: string): HTMLMetaElement {
  const existing = document.head.querySelector<HTMLMetaElement>(
    `meta[property="${property}"]`,
  );
  if (existing) return existing;
  const meta = document.createElement('meta');
  meta.setAttribute('property', property);
  document.head.appendChild(meta);
  return meta;
}

function ensureCanonical(): HTMLLinkElement {
  const existing = document.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  if (existing) return existing;
  const link = document.createElement('link');
  link.rel = 'canonical';
  document.head.appendChild(link);
  return link;
}

/**
 * Título, descripción, canónica y robots de una página pública. Al desmontar
 * restaura lo anterior para que una ruta sin SEO no herede metadatos.
 */
export function usePageMeta({
  title,
  description = DEFAULT_DESCRIPTION,
  canonicalPath,
  noindex = false,
}: PageMeta): void {
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const previousTitle = document.title;
    const descriptionMeta = ensureMeta('description');
    const previousDescription = descriptionMeta.content;
    const robotsMeta = ensureMeta('robots');
    const ogTitle = ensureProperty('og:title');
    const previousOgTitle = ogTitle.content;
    const ogDescription = ensureProperty('og:description');
    const previousOgDescription = ogDescription.content;
    const canonical = canonicalPath ? ensureCanonical() : null;
    const previousCanonical = canonical?.href ?? null;
    const previousRobotsContent = robotsMeta.getAttribute('content');

    document.title = title;
    descriptionMeta.content = description;
    ogTitle.content = title;
    ogDescription.content = description;
    if (canonical && canonicalPath) canonical.href = absoluteUrl(canonicalPath);
    // Una página indexable declara `index,follow`: dejar el meta vacío hacía
    // que un `noindex` previo o un contenido vacío se heredara entre rutas.
    robotsMeta.content = noindex ? 'noindex,follow' : 'index,follow';

    return () => {
      document.title = previousTitle;
      descriptionMeta.content = previousDescription;
      ogTitle.content = previousOgTitle;
      ogDescription.content = previousOgDescription;
      if (previousRobotsContent === null) {
        robotsMeta.removeAttribute('content');
      } else {
        robotsMeta.content = previousRobotsContent;
      }
      if (canonical) {
        if (previousCanonical) canonical.href = previousCanonical;
        else canonical.remove();
      }
    };
  }, [title, description, canonicalPath, noindex]);
}
