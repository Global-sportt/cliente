import { useQueries, useQuery } from '@tanstack/react-query';
import { ApiError, shouldRetry } from '../api/client';
import {
  establishmentKeys,
  fetchMyEstablishments,
  fetchSpaces,
  type MyEstablishment,
  type SpaceSummary,
} from '../api/establishments';
import { useAuth } from '../auth/AuthProvider';
import {
  PREVIEW_COURT_ID,
  PREVIEW_ESTABLISHMENT_ID,
  routesPreviewOpen,
} from '../auth/routePreview';
import { courtPhotoSrc, type CourtItem, type SportKind } from './model';
import { sportCoverPath } from '../lib/spaceCovers';

const MANAGER_GROUPS = ['owner', 'staff'] as const;

export type CourtsStatus = 'loading' | 'error' | 'ready';

function isManager(membership: MyEstablishment): boolean {
  return MANAGER_GROUPS.some((group) => membership.groups.includes(group));
}

function sportKind(sport: string | null): SportKind {
  const value = (sport ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (value.includes('fut')) return 'futbol';
  if (value.includes('ten')) return 'tenis';
  if (value.includes('bas')) return 'basquet';
  return 'padel';
}

function toCourt(space: SpaceSummary, establishmentId: string): CourtItem {
  return {
    id: space.id,
    establishmentId,
    name: space.name,
    status: space.status === 'active' ? 'active' : 'inactive',
    image: space.presentationImageUrl ?? sportCoverPath(space.sport),
    href: `/panel/${establishmentId}/espacios`,
    sport: sportKind(space.sport),
  };
}

const previewVenue = (): MyEstablishment => ({
  id: PREVIEW_ESTABLISHMENT_ID,
  name: 'Sede (vista previa)',
  slug: 'vista-previa',
  status: 'active',
  groups: ['owner'],
});

export function useOwnerCourts() {
  const { status } = useAuth();
  // La vista previa sin guards es solo de desarrollo: con el flag inline el
  // bloque de demo (y su fixture) desaparece del bundle de producción.
  const preview = import.meta.env.DEV && routesPreviewOpen() && status === 'authenticated';

  const establishments = useQuery({
    queryKey: establishmentKeys.mine,
    queryFn: fetchMyEstablishments,
    retry: shouldRetry,
    enabled: status === 'authenticated' && !preview,
  });

  const memberships = establishments.data ?? [];
  const managed = memberships.filter(
    (membership) => membership.status === 'active' && isManager(membership),
  );

  const spaceQueries = useQueries({
    queries: preview
      ? []
      : managed.map((venue) => ({
          queryKey: establishmentKeys.spaces(venue.id),
          queryFn: () => fetchSpaces(venue.id),
          retry: shouldRetry,
        })),
  });

  if (preview) {
    const venue = previewVenue();
    const courts: CourtItem[] = [
      {
        id: PREVIEW_COURT_ID,
        establishmentId: PREVIEW_ESTABLISHMENT_ID,
        name: 'Cancha demo (prueba)',
        status: 'active',
        image: courtPhotoSrc(),
        href: `/panel/${PREVIEW_ESTABLISHMENT_ID}/espacios`,
        sport: 'padel',
      },
    ];
    return {
      courts,
      courtCount: courts.length,
      courtsStatus: 'ready' as CourtsStatus,
      spacesStatusByVenue: { [PREVIEW_ESTABLISHMENT_ID]: 'ready' as CourtsStatus },
      canManage: true,
      owner: true,
      staff: false,
      venue,
      venues: [venue],
      pendingEstablishments: false,
      establishmentsError: false,
      establishmentsStatus: null,
    };
  }

  const spacesStatusByVenue: Record<string, CourtsStatus> = {};
  managed.forEach((venue, index) => {
    const query = spaceQueries[index];
    spacesStatusByVenue[venue.id] = query?.isPending
      ? 'loading'
      : query?.isError
        ? 'error'
        : 'ready';
  });

  const spacesPending = managed.length > 0 && spaceQueries.some((query) => query.isPending);
  const spacesError = spaceQueries.some((query) => query.isError);
  const pendingEstablishments = status === 'authenticated' && establishments.isPending;
  const courtsStatus: CourtsStatus = pendingEstablishments || spacesPending
    ? 'loading'
    : establishments.isError || spacesError
      ? 'error'
      : 'ready';

  // Las canchas de una sede no dependen de que las demás hayan cargado bien.
  const courts = managed.flatMap((venue, index) => {
    const spaces = spaceQueries[index]?.data;
    return spaces ? spaces.map((space) => toCourt(space, venue.id)) : [];
  });

  return {
    courts,
    courtCount: courts.length,
    courtsStatus,
    spacesStatusByVenue,
    canManage: managed.length > 0,
    owner: managed.some((venue) => venue.groups.includes('owner')),
    staff: managed.some((venue) => venue.groups.includes('staff')),
    venue: managed[0] ?? null,
    venues: managed,
    pendingEstablishments,
    establishmentsError: establishments.isError,
    establishmentsStatus: establishments.error instanceof ApiError ? establishments.error.status : null,
  };
}
