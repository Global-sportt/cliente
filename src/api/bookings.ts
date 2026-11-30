import { request } from './client';

export type BookingStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'checked_in'
  | 'completed'
  | 'cancelled'
  | 'expired'
  | 'no_show';

export type PaymentMethod = 'cash' | 'transfer' | 'card';

export interface Booking {
  id: string;
  publicCode: string;
  establishmentId: string;
  spaceId: string;
  playerId: string;
  createdByUserId: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  /** Minor units serialized as a decimal string by the API. */
  totalMinor: string;
  currency: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookingListQuery {
  status?: BookingStatus;
  spaceId?: string;
  playerId?: string;
  /** Local calendar day (`YYYY-MM-DD`) in the establishment timezone. */
  date?: string;
}

export const bookingKeys = {
  list: (establishmentId: string, query: BookingListQuery = {}) =>
    ['bookings', establishmentId, query] as const,
};

export function fetchEstablishmentBookings(
  establishmentId: string,
  query: BookingListQuery = {},
): Promise<Booking[]> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.spaceId) params.set('spaceId', query.spaceId);
  if (query.playerId) params.set('playerId', query.playerId);
  if (query.date) params.set('date', query.date);
  const search = params.toString();

  return request<Booking[]>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings${
      search ? `?${search}` : ''
    }`,
  );
}

export function updateBookingStatus(
  establishmentId: string,
  bookingId: string,
  status: BookingStatus,
): Promise<Booking> {
  return request<Booking>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  );
}
