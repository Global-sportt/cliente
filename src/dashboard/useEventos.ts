import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import {
  eventosKeys,
  fetchCompetition,
  fetchCompetitions,
  fetchPlayerCompetitions,
  fetchSports,
  type Competition,
  type CompetitionStatus,
} from '../api/eventos';
import { fetchPermissions, permissionsKeys } from '../api/permissions';
import { hasPermission } from '../auth/permissionScope';
import { permissionsFixture } from '../auth/permissionsFixture';
import { useAuth } from '../auth/AuthProvider';
import { authzGuardEnabled } from '../auth/guardMode';

/** Catálogo de deportes que siembra la API (fútbol, pádel, tenis). */
export function useEventSports(establishmentId?: string) {
  return useQuery({
    queryKey: eventosKeys.sports(establishmentId ?? 'none'),
    queryFn: () => fetchSports(establishmentId!),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
    staleTime: 5 * 60_000,
  });
}

export function useCompetitions(
  establishmentId?: string,
  filters: { status?: CompetitionStatus; sportCode?: string } = {},
) {
  return useQuery({
    queryKey: [
      ...eventosKeys.competitions(establishmentId ?? 'none'),
      filters.status ?? null,
      filters.sportCode ?? null,
    ],
    queryFn: () =>
      fetchCompetitions(establishmentId!, {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.sportCode ? { sportCode: filters.sportCode } : {}),
      }),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });
}

export function useCompetitionDetail(
  establishmentId?: string,
  competitionId?: string,
) {
  return useQuery({
    queryKey: eventosKeys.competition(
      establishmentId ?? 'none',
      competitionId ?? 'none',
    ),
    queryFn: () => fetchCompetition(establishmentId!, competitionId!),
    enabled: Boolean(establishmentId && competitionId),
    retry: shouldRetry,
  });
}

/** Competencias publicadas que ve el jugador en la vitrina. */
export function usePlayerCompetitions(
  establishmentId?: string,
  sportCode?: string,
) {
  return useQuery<Competition[]>({
    queryKey: eventosKeys.playerCompetitions(establishmentId ?? 'none', sportCode),
    queryFn: () => fetchPlayerCompetitions(establishmentId!, sportCode),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });
}

/**
 * Sedes que el usuario puede gestionar para eventos.
 *
 * La API exige `eventos:manage` de alcance `establishment` en cada sede
 * participante; el selector solo ofrece las que pasan esa comprobación. Con el
 * guard apagado (desarrollo) se usa el fixture, como el resto del portal.
 */
export function useAuthorizedEventVenues(venueIds: string[]) {
  const { status } = useAuth();
  const strict = authzGuardEnabled;

  const queries = useQueries({
    queries: venueIds.map((venueId) => ({
      queryKey: permissionsKeys.forEstablishment(venueId),
      queryFn: () => fetchPermissions(venueId),
      enabled: strict && status === 'authenticated',
      retry: shouldRetry,
      staleTime: 0,
    })),
  });

  const authorized = useMemo(() => {
    const result: string[] = [];
    venueIds.forEach((venueId, index) => {
      const snapshot = strict ? queries[index]?.data : permissionsFixture(venueId);
      if (
        snapshot &&
        hasPermission(snapshot.permissions, 'eventos:manage', 'tenant')
      ) {
        result.push(venueId);
      }
    });
    return result;
  }, [venueIds, queries, strict]);

  return {
    authorized,
    isLoading: strict && queries.some((query) => query.isPending),
  };
}
