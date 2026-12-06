import { useQuery } from '@tanstack/react-query';
import { ApiError, shouldRetry } from '../api/client';
import { establishmentKeys, fetchEstablishment } from '../api/establishments';
import {
  fetchCustomers,
  fetchDayCloses,
  fetchMemberships,
  fetchTenantBookings,
  venueKeys,
} from '../api/venue';
import { useActiveEstablishmentId } from './activeVenue';
import { useOwnerCourts, type CourtsStatus } from './useOwnerCourts';
import { dateInTimeZone, monthStart } from './venueTime';

export { selectEstablishment } from './activeVenue';

export function useVenueData() {
  const owner = useOwnerCourts();
  const picked = useActiveEstablishmentId();
  const establishmentId =
    picked && owner.venues.some((venue) => venue.id === picked)
      ? picked
      : (owner.venues[0]?.id ?? null);
  const venue = owner.venues.find((item) => item.id === establishmentId) ?? null;

  const detail = useQuery({
    queryKey: establishmentKeys.detail(establishmentId ?? 'none'),
    queryFn: () => fetchEstablishment(establishmentId!),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const timeZone = detail.data?.timezone;

  const bookings = useQuery({
    queryKey: venueKeys.bookings(establishmentId ?? 'none'),
    queryFn: () => fetchTenantBookings(establishmentId!, {}, timeZone ?? undefined),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const customers = useQuery({
    queryKey: venueKeys.customers(establishmentId ?? 'none'),
    queryFn: () => fetchCustomers(establishmentId!, 100),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const memberships = useQuery({
    queryKey: venueKeys.memberships(establishmentId ?? 'none'),
    queryFn: () => fetchMemberships(establishmentId!),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const today = timeZone ? dateInTimeZone(timeZone) : null;
  const from = today ? monthStart(today) : null;

  const dayCloses = useQuery({
    queryKey: venueKeys.dayCloses(establishmentId ?? 'none', from ?? '', today ?? ''),
    queryFn: () => fetchDayCloses(establishmentId!, from!, today!),
    enabled: Boolean(establishmentId && from && today),
    retry: (failureCount, error) => {
      if (error instanceof ApiError && error.status === 403) return false;
      return shouldRetry(failureCount, error);
    },
  });

  const courts = establishmentId
    ? owner.courts.filter((court) => court.establishmentId === establishmentId)
    : [];
  const courtsStatus: CourtsStatus = establishmentId
    ? (owner.spacesStatusByVenue[establishmentId] ?? 'loading')
    : 'loading';

  return {
    ...owner,
    venue,
    establishmentId,
    courts,
    courtCount: courts.length,
    courtsStatus,
    detail,
    bookings,
    customers,
    memberships,
    dayCloses,
    timeZone: timeZone ?? null,
    currency: detail.data?.currency ?? null,
    today,
  };
}
