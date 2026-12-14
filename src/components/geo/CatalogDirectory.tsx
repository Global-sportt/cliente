import { Link } from 'react-router-dom';
import type { PublicCatalogFilters } from '../../api/geo';
import { cityPath, sportPath } from '../../lib/geo';

/** Enlaces internos del catálogo: refuerzan el descubrimiento y el sitemap. */
export function CatalogDirectory({
  filters,
}: {
  filters: PublicCatalogFilters | undefined;
}) {
  const cities = (filters?.cities ?? []).filter((city) => city.slug).slice(0, 10);
  const sports = (filters?.sports ?? []).filter((sport) => sport.slug).slice(0, 10);

  if (cities.length === 0 && sports.length === 0) return null;

  return (
    <nav className="geo-directory" aria-label="Explorar por ciudad y deporte">
      {cities.length > 0 && (
        <div>
          <h2>Ciudades</h2>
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
        </div>
      )}
      {sports.length > 0 && (
        <div>
          <h2>Deportes</h2>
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
        </div>
      )}
    </nav>
  );
}
