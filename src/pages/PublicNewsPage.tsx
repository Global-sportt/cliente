import { useMemo, useState } from 'react';
import { PublicShell } from '../components/public/PublicShell';
import { todayKey } from '../mocks/ownerContent';
import {
  formatNewsDate,
  newsDateTime,
  newsHref,
  newsScopeLabel,
  newsSummary,
  selectPublicNews,
  type NewsScope,
} from '../public/news';
import { newsListMeta, usePageMeta } from '../public/newsSeo';
import { usePublicNews } from '../public/usePublicNews';

type ScopeFilter = NewsScope | 'all';

const FILTERS: Array<{ value: ScopeFilter; label: string }> = [
  { value: 'all', label: 'Todas' },
  { value: 'venue', label: 'De sede' },
  { value: 'general', label: 'Generales' },
];

/** Listado público de noticias publicadas por las sedes. */
export function PublicNewsPage() {
  const { ready, items } = usePublicNews();
  const [scope, setScope] = useState<ScopeFilter>('all');
  const today = todayKey();
  const meta = useMemo(() => newsListMeta(), []);
  usePageMeta(meta);

  const published = useMemo(
    () => selectPublicNews(items, { today }),
    [items, today],
  );
  const visible = useMemo(
    () => selectPublicNews(items, { today, scope }),
    [items, today, scope],
  );

  const counts: Record<ScopeFilter, number> = {
    all: published.length,
    venue: published.filter((item) => item.scope === 'venue').length,
    general: published.filter((item) => item.scope === 'general').length,
  };

  return (
    <PublicShell current="noticias">
      <section className="public-hero">
        <p className="eyebrow eyebrow-dark">Publicaciones</p>
        <h1>Noticias</h1>
        <p>
          Novedades, eventos y avisos que las sedes publican para sus jugadores.
        </p>
      </section>

      <div className="news-filters" role="group" aria-label="Filtrar noticias por alcance">
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            className="button button-ghost news-filter"
            aria-pressed={scope === filter.value}
            onClick={() => setScope(filter.value)}
          >
            {filter.label} <span className="news-count">{counts[filter.value]}</span>
          </button>
        ))}
      </div>

      {!ready ? (
        <p className="news-empty" role="status">
          Cargando noticias…
        </p>
      ) : visible.length === 0 ? (
        <div className="news-empty-block">
          <p className="news-empty">
            Todavía no hay noticias publicadas
            {scope === 'all' ? '' : scope === 'venue' ? ' por una sede' : ' generales'}.
          </p>
          <p className="news-empty-hint">
            Cuando una sede publique una noticia aparecerá aquí. No mostramos
            contenido de ejemplo como si fuera real.
          </p>
        </div>
      ) : (
        <ul className="news-grid" aria-label="Noticias publicadas">
          {visible.map((item) => (
            <li key={item.id}>
              <article className="news-card">
                {item.imageUrl ? (
                  <img className="news-card-media" src={item.imageUrl} alt="" loading="lazy" />
                ) : null}
                <div className="news-meta">
                  <span className="news-chip">{newsScopeLabel(item.scope)}</span>
                  <span className="news-chip news-chip-muted">{item.category}</span>
                  <time dateTime={newsDateTime(item.createdAt)}>
                    {formatNewsDate(item.createdAt)}
                  </time>
                </div>
                <h2>
                  <a href={newsHref(item.id)}>{item.title}</a>
                </h2>
                <p>{newsSummary(item.body)}</p>
                <a className="text-link" href={newsHref(item.id)}>
                  Leer noticia
                </a>
              </article>
            </li>
          ))}
        </ul>
      )}
    </PublicShell>
  );
}
