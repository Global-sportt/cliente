import { useQueries, useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import {
  establishmentKeys,
  fetchMyEstablishments,
  fetchSpaces,
  type MyEstablishment,
  type SpaceSummary,
} from '../api/establishments';
import { courtPhotoSrc, previewCourts, type CourtItem } from './model';

function toCourt(space: SpaceSummary, establishmentId: string): CourtItem {
  return {
    id: space.id,
    name: space.name,
    status: space.status === 'active' ? 'active' : 'inactive',
    image: courtPhotoSrc(),
    href: `/panel/${establishmentId}/espacios`,
  };
}

export function useOwnerCourts() {
  const establishments = useQuery({
    queryKey: establishmentKeys.mine,
    queryFn: fetchMyEstablishments,
    retry: shouldRetry,
  });

  const active: MyEstablishment[] = (establishments.data ?? []).filter(
    (membership) => membership.status === 'active',
  );

  const spaceQueries = useQueries({
    queries: active.map((venue) => ({
      queryKey: establishmentKeys.spaces(venue.id),
      queryFn: () => fetchSpaces(venue.id),
      retry: shouldRetry,
    })),
  });

  const liveCourts = active.flatMap((venue, index) => {
    const spaces = spaceQueries[index]?.data;
    return spaces ? spaces.map((space) => toCourt(space, venue.id)) : [];
  });

  const spacesReady = active.length > 0 && spaceQueries.every((query) => query.isSuccess);
  const courts = spacesReady && liveCourts.length > 0 ? liveCourts : previewCourts;
  const owner = active.some((venue) => venue.groups.includes('owner'));

  return {
    courts,
    courtCount: courts.length,
    usingLiveCourts: spacesReady && liveCourts.length > 0,
    venue: active[0] ?? null,
    venues: active,
    owner,
    pendingEstablishments: establishments.isPending,
  };
}
