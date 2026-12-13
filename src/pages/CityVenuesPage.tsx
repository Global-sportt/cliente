import { useParams } from 'react-router-dom';
import { GeoLayout } from '../components/geo/GeoLayout';
import { VenueCatalog } from '../components/geo/VenueCatalog';
import { cityPath, normalizeSlug } from '../lib/geo';
import { NotFoundPage } from './NotFoundPage';

export function CityVenuesPage() {
  const { city } = useParams();
  const slug = normalizeSlug(city);

  if (!slug) return <NotFoundPage />;

  return (
    <GeoLayout>
      <VenueCatalog
        mode="city"
        fixedCity={slug}
        canonicalPath={cityPath(slug)}
      />
    </GeoLayout>
  );
}
