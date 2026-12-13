import { useEffect, useState, type FormEvent } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  fetchPublicCatalogFilters,
  fetchPublicVenues,
  type PublicCatalogFilters,
} from '../../api/geo';
import { filterLabel, humanizeSlug } from '../../lib/geo';
import type { GeoPosition } from '../../lib/geolocation';
import { SITE_NAME, usePageMeta } from '../../lib/seo';
import { Alert } from '../Alert';
import { CatalogDirectory } from './CatalogDirectory';
import { EmptyCatalog } from './EmptyCatalog';
import { LocationConsent } from './LocationConsent';
import { VenueCard } from './VenueCard';

export type CatalogMode = 'catalog' | 'city' | 'sport';

interface VenueCatalogProps {
  mode: CatalogMode;
  /** Ciudad fija de la ruta `/sedes/ciudad/:city`. */
  fixedCity?: string;
  /** Deporte fijo de la ruta `/sedes/deporte/:sport`. */
  fixedSport?: string;
  canonicalPath: string;
}

function setOrDelete(
  params: URLSearchParams,
  key: string,
  value: string,
): void {
  if (value) params.set(key, value);
  else params.delete(key);
}

export function VenueCatalog({
  mode,
  fixedCity,
  fixedSport,
  canonicalPath,
}: VenueCatalogProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const city = fixedCity ?? searchParams.get('city') ?? '';
  const sport = fixedSport ?? searchParams.get('sport') ?? '';

  const [cityDraft, setCityDraft] = useState(city);
  const [sportDraft, setSportDraft] = useState(sport);
  const [position, setPosition] = useState<GeoPosition | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  useEffect(() => {
    setCityDraft(city);
    setSportDraft(sport);
  }, [city, sport]);

  const filtersQuery = useQuery({
    queryKey: ['public-catalog-filters'],
    queryFn: fetchPublicCatalogFilters,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const filters: PublicCatalogFilters | undefined = filtersQuery.data;

  // El API filtra por el nombre exacto de la ciudad: la ruta usa un slug, así
  // que se resuelve contra las facetas del catálogo. Si la ciudad aún no
  // aparece, el resultado vacío cae en la página de "sin resultados".
  const cityOption = filters?.cities.find((option) => option.slug === city);
  const cityFilter = city ? cityOption?.name ?? humanizeSlug(city) : '';
  const cityName = city ? cityOption?.name ?? humanizeSlug(city) : '';
  const sportName =
    mode === 'sport' ? filterLabel(filters?.sports, fixedSport ?? '') : '';

  const venuesQuery = useInfiniteQuery({
    queryKey: [
      'public-venues',
      {
        city: cityFilter,
        sport,
        position: position
          ? [position.latitude, position.longitude]
          : null,
      },
    ],
    queryFn: ({ pageParam }) =>
      fetchPublicVenues({
        city: cityFilter,
        sport,
        page: pageParam,
        latitude: position?.latitude ?? null,
        longitude: position?.longitude ?? null,
      }),
    initialPageParam: 1,
    // El contrato pagina por número: la siguiente página es `page + 1`.
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
    retry: 1,
  });

  // Si el servicio falla al calcular cercanía, se continúa por ciudad y se
  // retira el origen para no mostrar distancias de una consulta fallida.
  useEffect(() => {
    if (!position || !venuesQuery.isError) return;
    setPosition(null);
    setLocationNotice(
      'No pudimos ordenar por cercanía. Seguimos mostrando resultados por ciudad.',
    );
  }, [position, venuesQuery.isError]);

  const items = venuesQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const total = venuesQuery.data?.pages[0]?.total ?? null;
  const isEmpty =
    Boolean(venuesQuery.data) && items.length === 0 && !venuesQuery.isPending;
  const hasExtraFilters =
    (mode !== 'city' && Boolean(city)) || (mode !== 'sport' && Boolean(sport));

  const heading =
    mode === 'city'
      ? `Sedes en ${cityName}`
      : mode === 'sport'
        ? `Canchas de ${sportName}`
        : 'Sedes y canchas en Colombia';

  const description =
    mode === 'city'
      ? `Sedes y canchas deportivas activas en ${cityName}. Consulta horarios, fotos, ubicación y reserva con Global Sport.`
      : mode === 'sport'
        ? `Canchas de ${sportName} en Colombia. Compara sedes activas, horarios, fotos y ubicación en Global Sport.`
        : 'Catálogo de sedes y canchas deportivas activas en Colombia. Filtra por ciudad y deporte, revisa horarios, fotos y ubicación.';

  usePageMeta({
    title: isEmpty
      ? `No encontramos resultados | ${SITE_NAME}`
      : `${heading} | ${SITE_NAME}`,
    description,
    canonicalPath,
    noindex: isEmpty || hasExtraFilters,
  });

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (!fixedCity) setOrDelete(next, 'city', cityDraft.trim());
    if (!fixedSport) setOrDelete(next, 'sport', sportDraft.trim());
    setSearchParams(next);
  };

  const usePosition = (next: GeoPosition) => {
    setLocationNotice(null);
    setPosition(next);
  };

  const clearPosition = () => {
    setPosition(null);
    setLocationNotice(null);
  };

  const cities = filters?.cities ?? [];
  const sports = filters?.sports ?? [];

  return (
    <div className="geo-page">
      <section className="geo-hero">
        <p className="eyebrow">Catálogo Global Sport</p>
        <h1>{heading}</h1>
        <p className="geo-hero-lede">{description}</p>
      </section>

      <form
        className="geo-filters"
        aria-label="Filtrar sedes"
        onSubmit={applyFilters}
      >
        {!fixedCity && (
          <label className="geo-filter">
            <span>Ciudad</span>
            <select
              name="city"
              value={cityDraft}
              onChange={(event) => setCityDraft(event.target.value)}
            >
              <option value="">Todas las ciudades</option>
              {cities.map((option) => (
                <option key={option.slug} value={option.slug}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {!fixedSport && (
          <label className="geo-filter">
            <span>Deporte</span>
            <select
              name="sport"
              value={sportDraft}
              onChange={(event) => setSportDraft(event.target.value)}
            >
              <option value="">Todos los deportes</option>
              {sports.map((option) => (
                <option key={option.slug} value={option.slug}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <button type="submit" className="button button-primary">
          Aplicar filtros
        </button>
        {(city || sport) && (
          <Link className="geo-clear" to={canonicalPath}>
            Limpiar filtros
          </Link>
        )}
      </form>

      <LocationConsent
        position={position}
        onPosition={usePosition}
        onClear={clearPosition}
      />

      {locationNotice && (
        <p className="geo-notice" role="status">
          {locationNotice}
        </p>
      )}

      <div className="geo-results-head">
        <h2 className="geo-results-title">Sedes disponibles</h2>
        <p className="geo-results-count" aria-live="polite">
          {venuesQuery.isPending
            ? 'Cargando sedes…'
            : items.length === 0
              ? 'Sin sedes para esta búsqueda.'
              : total !== null
                ? `Mostrando ${items.length} de ${total} sedes.`
                : `${items.length} ${items.length === 1 ? 'sede' : 'sedes'}.`}
        </p>
      </div>

      {venuesQuery.isError && !position && (
        <div className="geo-error">
          <Alert error={venuesQuery.error} />
          <button
            type="button"
            className="button button-ghost"
            onClick={() => void venuesQuery.refetch()}
          >
            Reintentar
          </button>
        </div>
      )}

      {venuesQuery.isPending && (
        <p className="geo-loading" role="status">
          Cargando sedes…
        </p>
      )}

      {isEmpty ? (
        <EmptyCatalog
          mode={mode}
          name={cityName || sportName}
          clearPath={canonicalPath}
        />
      ) : (
        items.length > 0 && (
          <ul className="geo-venue-grid">
            {items.map((venue) => (
              <VenueCard key={venue.slug} venue={venue} />
            ))}
          </ul>
        )
      )}

      {venuesQuery.hasNextPage && (
        <nav className="geo-pagination" aria-label="Paginación de sedes">
          <button
            type="button"
            className="button button-ghost"
            onClick={() => void venuesQuery.fetchNextPage()}
            disabled={venuesQuery.isFetchingNextPage}
          >
            {venuesQuery.isFetchingNextPage ? 'Cargando más…' : 'Cargar más sedes'}
          </button>
        </nav>
      )}

      <CatalogDirectory filters={filters} />

      <p className="geo-sitemap-link">
        ¿Buscas todas las ciudades y deportes?{' '}
        <Link to="/mapa-del-sitio">Consulta el mapa del sitio</Link>.
      </p>
    </div>
  );
}
