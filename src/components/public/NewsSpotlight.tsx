import { useId, type ReactNode } from 'react';
import { formatNewsDate, newsDateTime, type NewsScope } from '../../public/news';

/**
 * Bloque reutilizable de noticias.
 *
 * No depende del router ni del store: la landing del integrador lo importa
 * desde `src/components/public` y le pasa sus propios elementos. Si no hay
 * noticias muestra un vacío honesto; nunca inventa tarjetas.
 */
export interface NewsSpotlightItem {
  id: string;
  title: string;
  summary?: string;
  category?: string;
  scope?: NewsScope;
  publishedAt: string;
  imageUrl?: string | null;
  href?: string;
}

export interface NewsSpotlightProps {
  items: readonly NewsSpotlightItem[];
  title?: string;
  emptyMessage?: string;
  loading?: boolean;
  loadingMessage?: string;
  limit?: number;
  hrefFor?: (item: NewsSpotlightItem) => string;
  onSelect?: (item: NewsSpotlightItem) => void;
  id?: string;
  className?: string;
}

function itemHref(
  item: NewsSpotlightItem,
  hrefFor?: (item: NewsSpotlightItem) => string,
): string | null {
  return hrefFor?.(item) ?? item.href ?? null;
}

function ItemBody({ item }: { item: NewsSpotlightItem }) {
  return (
    <>
      {item.imageUrl ? (
        <img className="news-thumb" src={item.imageUrl} alt="" loading="lazy" />
      ) : null}
      <div className="news-item-copy">
        <div className="news-meta">
          {item.scope ? (
            <span className="news-chip">{item.scope === 'general' ? 'General' : 'Sede'}</span>
          ) : null}
          {item.category ? <span className="news-chip news-chip-muted">{item.category}</span> : null}
          <time dateTime={newsDateTime(item.publishedAt)}>
            {formatNewsDate(item.publishedAt)}
          </time>
        </div>
        <h3>{item.title}</h3>
        {item.summary ? <p>{item.summary}</p> : null}
      </div>
    </>
  );
}

function ItemWrapper({
  item,
  hrefFor,
  onSelect,
  children,
}: {
  item: NewsSpotlightItem;
  hrefFor?: (item: NewsSpotlightItem) => string;
  onSelect?: (item: NewsSpotlightItem) => void;
  children: ReactNode;
}) {
  const href = itemHref(item, hrefFor);
  if (href) {
    return (
      <a className="news-item" href={href}>
        {children}
      </a>
    );
  }
  if (onSelect) {
    return (
      <button type="button" className="news-item" onClick={() => onSelect(item)}>
        {children}
      </button>
    );
  }
  return <div className="news-item">{children}</div>;
}

export function NewsSpotlight({
  items,
  title = 'Últimas noticias',
  emptyMessage = 'Todavía no hay noticias publicadas.',
  loading = false,
  loadingMessage = 'Cargando noticias…',
  limit,
  hrefFor,
  onSelect,
  id,
  className,
}: NewsSpotlightProps) {
  const autoId = useId();
  const headingId = `${id ?? autoId}-title`;
  const visible = limit ? items.slice(0, limit) : items;

  return (
    <section
      id={id}
      className={className ? `news-spotlight ${className}` : 'news-spotlight'}
      aria-labelledby={headingId}
      aria-busy={loading || undefined}
    >
      <div className="news-spotlight-head">
        <h2 id={headingId}>{title}</h2>
        <a className="text-link" href="/noticias">
          Ver todas
        </a>
      </div>

      {loading ? (
        <p className="news-empty" role="status">
          {loadingMessage}
        </p>
      ) : visible.length === 0 ? (
        <p className="news-empty">{emptyMessage}</p>
      ) : (
        <ul className="news-spotlight-list">
          {visible.map((item) => (
            <li key={item.id}>
              <ItemWrapper item={item} hrefFor={hrefFor} onSelect={onSelect}>
                <ItemBody item={item} />
              </ItemWrapper>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
