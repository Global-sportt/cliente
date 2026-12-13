import { useQuery } from '@tanstack/react-query';
import { ApiError, shouldRetry } from '../api/client';
import {
  fetchVenueCapabilities,
  subscriptionKeys,
  type VenueCapabilities,
} from '../api/subscriptions';
import { useActiveEstablishmentId } from './activeVenue';
import { useOwnerCourts } from './useOwnerCourts';

/**
 * Plan activo de la sede en el contexto del panel.
 *
 * Reutiliza `GET /establishments/:id/capabilities`, el único endpoint de plan
 * que la API publica hoy. Si la API no lo expone (404) o el usuario no tiene
 * permiso (403) no se inventa un plan: `plan` queda `null` y el aviso de mejora
 * no se pinta.
 */
export function useOwnerPlan() {
  const picked = useActiveEstablishmentId();
  const { venues } = useOwnerCourts();
  const establishmentId =
    picked && venues.some((venue) => venue.id === picked)
      ? picked
      : (venues[0]?.id ?? null);

  const query = useQuery<VenueCapabilities>({
    queryKey: subscriptionKeys.capabilities(establishmentId ?? undefined),
    queryFn: () => fetchVenueCapabilities(establishmentId!),
    enabled: Boolean(establishmentId),
    retry: (failureCount, error) => {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        return false;
      }
      return shouldRetry(failureCount, error);
    },
    staleTime: 60_000,
  });

  return {
    establishmentId,
    plan: query.data?.plan ?? null,
    capabilities: query.data?.capabilities ?? [],
    isLoading: query.isPending && Boolean(establishmentId),
    error: query.error ?? null,
    refetch: query.refetch,
  };
}
