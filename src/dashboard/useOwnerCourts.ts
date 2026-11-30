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
import { courtPhotoSrc, type CourtItem, type SportKind } from './model';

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
    image: courtPhotoSrc(),
    href: `/panel/${establishmentId}/espacios`,
    sport: sportKind(space.sport),
  };
}

export function useOwnerCourts() {
  const { status } = useAuth();
  const establishments = useQuery({
    queryKey: establishmentKeys.mine,
    queryFn: fetchMyEstablishments,
    retry: shouldRetry,
    enabled: status === 'authenticated',
  });

  const memberships = establishments.data ?? [];
  const managed = memberships.filter(
    (membership) => membership.status === 'active' && isManager(membership),
  );

  const spaceQueries = useQueries({
    queries: managed.map((venue) => ({
      queryKey: establishmentKeys.spaces(venue.id),
      queryFn: () => fetchSpaces(venue.id),
      retry: shouldRetry,
    })),
  });

  const spacesPending = managed.length > 0 && spaceQueries.some((query) => query.isPending);
  const spacesError = spaceQueries.some((query) => query.isError);
  const pendingEstablishments = status === 'authenticated' && establishments.isPending;
  const courtsStatus: CourtsStatus = pendingEstablishments || spacesPending
    ? 'loading'
    : establishments.isError || spacesError
      ? 'error'
      : 'ready';

  const courts = courtsStatus === 'ready'
    ? managed.flatMap((venue, index) => {
        const spaces = spaceQueries[index]?.data;
        return spaces ? spaces.map((space) => toCourt(space, venue.id)) : [];
      })
    : [];

  return {
    courts,
    courtCount: courts.length,
    courtsStatus,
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
