import { useParams } from 'react-router-dom';
import { GeoLayout } from '../components/geo/GeoLayout';
import { VenueCatalog } from '../components/geo/VenueCatalog';
import { normalizeSlug, sportPath } from '../lib/geo';
import { NotFoundPage } from './NotFoundPage';

export function SportVenuesPage() {
  const { sport } = useParams();
  const slug = normalizeSlug(sport);

  if (!slug) return <NotFoundPage />;

  return (
    <GeoLayout>
      <VenueCatalog
        mode="sport"
        fixedSport={slug}
        canonicalPath={sportPath(slug)}
      />
    </GeoLayout>
  );
}
