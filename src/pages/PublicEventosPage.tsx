import { useMemo, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  PUBLIC_EVENTS_PAGE_SIZE,
  collectPublicEventFilters,
  fetchPublicEvents,
} from '../api/publicEvents';
import { Alert } from '../components/Alert';
import { usePageMeta } from '../lib/seo';
import {
  PUBLIC_EVENTS_PATH,
  eventFilterOptions,
  eventScheduleLabel,
  eventSlotsLabel,
  publicEventPath,
  readEventFilters,
} from '../public/eventos';

/**
 * Vitrina pública de eventos (m3ah).
 *
 * Anónima e indexable: lista los eventos que la API publica en
 * `GET /public/events`, filtra por ciudad y deporte con los valores que el
 * propio listado devuelve y pagina por número. No reemplaza el portal
 * autenticado de eventos ni lee convocatorias: aquí solo se enlaza la ficha
 * pública y, desde ella, el flujo real de inscripción.
 */
export function PublicEventosPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readEventFilters(searchParams);
  const filtered = Boolean(filters.city || filters.sport);

  const facets = useQuery({
    queryKey: ['public-event-filters'],
    queryFn: () => collectPublicEventFilters(),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const eventsQuery = useInfiniteQuery({
    queryKey: ['public-events', { city: filters.city, sport: filters.sport }],
    queryFn: ({ pageParam }) =>
      fetchPublicEvents({
        city: filters.city,
        sport: filters.sport,
        page: pageParam,
        pageSize: PUBLIC_EVENTS_PAGE_SIZE,
      }),
    initialPageParam: 1,
    // El contrato pagina por número: la siguiente página es `page + 1`.
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
    retry: 1,
  });

  const items = eventsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const total = eventsQuery.data?.pages[0]?.total ?? null;
  const isEmpty =
    Boolean(eventsQuery.data) && items.length === 0 && !eventsQuery.isPending;

  const cityOptions = useMemo(
    () => eventFilterOptions(facets.data?.cities ?? [], filters.city),
    [facets.data?.cities, filters.city],
  );
  const sportOptions = useMemo(
    () => eventFilterOptions(facets.data?.sports ?? [], filters.sport),
    [facets.data?.sports, filters.sport],
  );

  usePageMeta({
    title: filtered
      ? 'Eventos deportivos por ciudad y deporte'
      : 'Eventos deportivos abiertos',
    description:
      'Consulta los eventos deportivos publicados por las sedes: fecha, sede, cupos disponibles e inscripción. Filtra por ciudad y deporte.',
    canonicalPath: PUBLIC_EVENTS_PATH,
    noindex: filtered || isEmpty,
  });

  const applyFilter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    const city = String(data.get('city') ?? '').trim();
    const sport = String(data.get('sport') ?? '').trim();
    if (city) next.set('city', city);
    if (sport) next.set('sport', sport);
    setSearchParams(next);
  };

  const heading = filtered ? 'Eventos filtrados' : 'Eventos deportivos abiertos';

  return (
    <div className="site-page geo-page">
      <section className="geo-hero">
        <p className="eyebrow">Agenda Global Sport</p>
        <h1>{heading}</h1>
        <p className="geo-hero-lede">
          Competencias y eventos que las sedes publican para jugadores. Revisa
          fecha, sede y cupos; para inscribirte necesitas tu cuenta.
        </p>
      </section>

      <form
        className="geo-filters"
        aria-label="Filtrar eventos por ciudad y deporte"
        onSubmit={applyFilter}
      >
        <label className="geo-filter">
          <span>Ciudad</span>
          <select name="city" defaultValue={filters.city} key={`city-${filters.city}`}>
            <option value="">Todas las ciudades</option>
            {cityOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="geo-filter">
          <span>Deporte</span>
          <select name="sport" defaultValue={filters.sport} key={`sport-${filters.sport}`}>
            <option value="">Todos los deportes</option>
            {sportOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <button type="submit" className="button button-primary">
          Aplicar filtros
        </button>
        {filtered && (
          <Link className="geo-clear" to={PUBLIC_EVENTS_PATH}>
            Limpiar filtros
          </Link>
        )}
      </form>

      {facets.isError && (
        <p className="geo-notice" role="status">
          No pudimos cargar las opciones de ciudad y deporte. El listado sigue
          disponible; si abres un enlace filtrado, el filtro se aplica igual.
        </p>
      )}

      <div className="geo-results-head">
        <h2 className="geo-results-title">Eventos publicados</h2>
        <p className="geo-results-count" aria-live="polite">
          {eventsQuery.isPending
            ? 'Cargando eventos…'
            : items.length === 0
              ? 'Sin eventos para esta búsqueda.'
              : total !== null
                ? `Mostrando ${items.length} de ${total} eventos.`
                : `${items.length} ${items.length === 1 ? 'evento' : 'eventos'}.`}
        </p>
      </div>

      {eventsQuery.isError && (
        <div className="geo-error">
          <Alert error={eventsQuery.error} />
          <button
            type="button"
            className="button button-ghost"
            onClick={() => void eventsQuery.refetch()}
          >
            Reintentar
          </button>
        </div>
      )}

      {eventsQuery.isPending && (
        <p className="geo-loading" role="status">
          Cargando eventos publicados…
        </p>
      )}

      {isEmpty &&
        (filtered ? (
          <div className="news-empty-block">
            <p className="news-empty">
              No hay eventos publicados con esos filtros.
            </p>
            <p className="news-empty-hint">
              Prueba con otra ciudad u otro deporte, o consulta todos los eventos.
            </p>
            <Link className="button button-ghost" to={PUBLIC_EVENTS_PATH}>
              Ver todos los eventos
            </Link>
          </div>
        ) : (
          <div className="news-empty-block">
            <p className="news-empty">Todavía no hay eventos publicados.</p>
            <p className="news-empty-hint">
              Cuando una sede publique un evento abierto, aparecerá aquí. No
              mostramos eventos de ejemplo.
            </p>
          </div>
        ))}

      {items.length > 0 && (
        <ul className="geo-venue-grid">
          {items.map((event) => (
            <li key={event.id}>
              <article className="dash-card evento-card">
                <header>
                  <p className="eyebrow">{event.sport}</p>
                  <h2>
                    <Link to={publicEventPath(event.id)}>{event.name}</Link>
                  </h2>
                </header>
                <p className="content-field-hint">
                  {event.establishment.name}
                  {event.establishment.city ? ` · ${event.establishment.city}` : ''}
                </p>
                <dl className="evento-card-data">
                  <div>
                    <dt>Fecha</dt>
                    <dd>
                      <time dateTime={event.startsAt ?? undefined}>
                        {eventScheduleLabel(event.startsAt, event.endsAt)}
                      </time>
                    </dd>
                  </div>
                  <div>
                    <dt>Cupos</dt>
                    <dd>{eventSlotsLabel(event.remainingSlots)}</dd>
                  </div>
                </dl>
                <Link className="button button-primary" to={publicEventPath(event.id)}>
                  Ver evento
                </Link>
              </article>
            </li>
          ))}
        </ul>
      )}

      {eventsQuery.hasNextPage && (
        <nav className="geo-pagination" aria-label="Paginación de eventos">
          <button
            type="button"
            className="button button-ghost"
            onClick={() => void eventsQuery.fetchNextPage()}
            disabled={eventsQuery.isFetchingNextPage}
          >
            {eventsQuery.isFetchingNextPage ? 'Cargando más…' : 'Cargar más eventos'}
          </button>
        </nav>
      )}
    </div>
  );
}
