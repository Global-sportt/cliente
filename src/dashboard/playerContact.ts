import type { Booking, EstablishmentCustomer } from '../api/venue';

export function resolvePlayerPhone(
  booking: Pick<Booking, 'playerId'> | undefined,
  customers: EstablishmentCustomer[] = [],
): string | null {
  if (!booking?.playerId) return null;
  const fromCustomer = customers.find((c) => c.id === booking.playerId)?.phone?.trim();
  return fromCustomer || null;
}