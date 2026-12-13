import { useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import { establishmentKeys, fetchEstablishment } from '../api/establishments';
import { useActiveEstablishmentId } from './activeVenue';
import { useOwnerCourts } from './useOwnerCourts';
import { dateInTimeZone } from './venueTime';

/**
 * Sede activa y su zona horaria, sin reservas ni clientes.
 *
 * Las pantallas de contenido solo necesitan el id, la fecha local y el nombre
 * de las sedes; usar `useVenueData` ahí disparaba consultas que no se usaban.
 */
export function useVenueContext() {
  const owner = useOwnerCourts();
  const picked = useActiveEstablishmentId();
  const establishmentId =
    picked && owner.venues.some((venue) => venue.id === picked)
      ? picked
      : (owner.venues[0]?.id ?? null);

  const detail = useQuery({
    queryKey: establishmentKeys.detail(establishmentId ?? 'none'),
    queryFn: () => fetchEstablishment(establishmentId!),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const timeZone = detail.data?.timezone ?? null;

  return {
    establishmentId,
    venues: owner.venues,
    pendingEstablishments: owner.pendingEstablishments,
    detail: detail.data,
    detailPending: detail.isPending,
    detailError: detail.error,
    timeZone,
    today: timeZone ? dateInTimeZone(timeZone) : null,
  };
}
