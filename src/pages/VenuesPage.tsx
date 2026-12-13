import { GeoLayout } from '../components/geo/GeoLayout';
import { VenueCatalog } from '../components/geo/VenueCatalog';

export function VenuesPage() {
  return (
    <GeoLayout>
      <VenueCatalog mode="catalog" canonicalPath="/sedes" />
    </GeoLayout>
  );
}
