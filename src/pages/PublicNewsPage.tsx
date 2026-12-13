import { useMemo, useState } from 'react';
import { newsErrorMessage } from '../api/news';
import { PublicationsShell } from '../components/public/PublicationsShell';
import {
  filterNewsByScope,
  formatNewsDate,
  newsDateTime,
  newsHref,
  newsScopeLabel,
  newsScopeOf,
  newsSummary,
  type NewsScopeFilter,
} from '../public/news';
import { newsListMeta, usePageMeta } from '../public/newsSeo';
import { usePublicNews } from '../public/usePublicNews';

const FILTERS: Array<{ value: NewsScopeFilter; label: string }> = [
  { value: 'all', label: 'Todas' },
  { value: 'venue', label: 'De sede' },
  { value: 'general', label: 'Generales' },
];

/** Listado público de noticias publicadas por las sedes. */
export function PublicNewsPage() {
  const {
    items,
    ready,
    isError,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = usePublicNews();
  const [scope, setScope] = useState<NewsScopeFilter>('all');
  const meta = useMemo(() => newsListMeta(), []);
  usePageMeta(meta);

  const visible = useMemo(() => filterNewsByScope(items, scope), [items, scope]);

  const counts: Record<NewsScopeFilter, number> = {
    all: items.length,
    venue: items.filter((item) => newsScopeOf(item) === 'venue').length,
    general: items.filter((item) => newsScopeOf(item) === 'general').length,
  };

  return (
    <PublicationsShell current="noticias">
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

      {isError ? (
        <div className="news-empty-block">
          <p className="news-empty" role="alert">
            {newsErrorMessage(error, 'list')}
          </p>
          <button type="button" className="button button-ghost" onClick={refetch}>
            Reintentar
          </button>
        </div>
      ) : !ready ? (
        <p className="news-empty" role="status">
          Cargando noticias…
        </p>
      ) : visible.length === 0 && hasNextPage ? (
        // El filtro puede vaciar la primera página sin que el feed esté
        // agotado: se ofrece seguir cargando en vez de afirmar que no existe.
        <div className="news-empty-block">
          <p className="news-empty">
            No hay noticias{scope === 'all' ? '' : scope === 'venue' ? ' de sede' : ' generales'} en
            lo que va cargado.
          </p>
          <p className="news-empty-hint">
            El servidor anuncia más páginas: carga más para seguir revisando.
          </p>
          <button
            type="button"
            className="button button-ghost"
            onClick={fetchNextPage}
            disabled={isFetchingNextPage}
          >
            {isFetchingNextPage ? 'Cargando…' : 'Cargar más noticias'}
          </button>
        </div>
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
        <>
          <ul className="news-grid" aria-label="Noticias publicadas">
            {visible.map((item) => (
              <li key={item.id}>
                <article className="news-card">
                  <div className="news-meta">
                    <span className="news-chip">
                      {newsScopeLabel(newsScopeOf(item))}
                    </span>
                    <time dateTime={newsDateTime(item.publishedAt)}>
                      {formatNewsDate(item.publishedAt)}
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
          {hasNextPage ? (
            <button
              type="button"
              className="button button-ghost"
              onClick={fetchNextPage}
              disabled={isFetchingNextPage}
            >
              {isFetchingNextPage ? 'Cargando…' : 'Cargar más noticias'}
            </button>
          ) : null}
        </>
      )}
    </PublicationsShell>
  );
}
