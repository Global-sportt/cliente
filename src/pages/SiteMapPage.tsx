import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchPublicCatalogFilters } from '../api/geo';
import { Alert } from '../components/Alert';
import { GeoLayout } from '../components/geo/GeoLayout';
import { cityPath, sportPath } from '../lib/geo';
import { SITE_NAME, usePageMeta } from '../lib/seo';

/** Índice navegable equivalente al sitemap XML. */
export function SiteMapPage() {
  const filtersQuery = useQuery({
    queryKey: ['public-catalog-filters'],
    queryFn: fetchPublicCatalogFilters,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  usePageMeta({
    title: `Mapa del sitio | ${SITE_NAME}`,
    description:
      'Ciudades, deportes, noticias y convocatorias con contenido publicado en Global Sport.',
    canonicalPath: '/mapa-del-sitio',
  });

  const cities = (filtersQuery.data?.cities ?? []).filter((city) => city.slug);
  const sports = (filtersQuery.data?.sports ?? []).filter((sport) => sport.slug);

  return (
    <GeoLayout>
      <div className="geo-page">
        <section className="geo-hero">
          <p className="eyebrow">Catálogo Global Sport</p>
          <h1>Mapa del sitio</h1>
          <p className="geo-hero-lede">
            Explora las sedes por ciudad o por deporte. También puedes{' '}
            <Link to="/sedes">ver el catálogo completo</Link>.
          </p>
        </section>

        {filtersQuery.isError && <Alert error={filtersQuery.error} />}
        {filtersQuery.isPending && (
          <p className="geo-loading" role="status">
            Cargando ciudades y deportes…
          </p>
        )}

        <div className="geo-sitemap-grid">
          <section aria-labelledby="geo-sitemap-publications">
            <h2 id="geo-sitemap-publications">Publicaciones</h2>
            <ul>
              <li>
                <Link to="/noticias">Noticias de las sedes</Link>
              </li>
              <li>
                <Link to="/convocatorias">Convocatorias abiertas</Link>
              </li>
            </ul>
          </section>

          <section aria-labelledby="geo-sitemap-cities">
            <h2 id="geo-sitemap-cities">Ciudades</h2>
            {cities.length === 0 ? (
              <p className="geo-muted">Todavía no hay ciudades publicadas.</p>
            ) : (
              <ul>
                {cities.map((city) => (
                  <li key={city.slug}>
                    <Link to={cityPath(city.slug)}>{city.name}</Link>
                    {typeof city.count === 'number' && (
                      <span className="geo-directory-count">{city.count}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="geo-sitemap-sports">
            <h2 id="geo-sitemap-sports">Deportes</h2>
            {sports.length === 0 ? (
              <p className="geo-muted">Todavía no hay deportes publicados.</p>
            ) : (
              <ul>
                {sports.map((sport) => (
                  <li key={sport.slug}>
                    <Link to={sportPath(sport.slug)}>{sport.name}</Link>
                    {typeof sport.count === 'number' && (
                      <span className="geo-directory-count">{sport.count}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </GeoLayout>
  );
}
