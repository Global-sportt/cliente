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
  lastPaymentReminderAt?: string | null;
  lastPaymentLinkEmailAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookingListQuery {
  status?: BookingStatus;
  spaceId?: string;
  playerId?: string;
  /** Local calendar day (`YYYY-MM-DD`) in the establishment timezone. */
  date?: string;
  limit?: number;
  cursor?: string;
}

export interface PaginatedBookings {
  items: Booking[];
  nextCursor: string | null;
  hasMore: boolean;
}

const BOOKINGS_LIST_MAX_LIMIT = 100;

export const bookingKeys = {
  list: (establishmentId: string, query: BookingListQuery = {}) =>
    ['bookings', establishmentId, query] as const,
  listPage: (
    establishmentId: string,
    page: { cursor?: string | null; limit: number },
  ) => ['bookings', establishmentId, 'page', page] as const,
  detail: (bookingId: string, establishmentId?: string | null) =>
    ['booking', bookingId, establishmentId ?? null] as const,
};

export const fetchEstablishmentBooking = (
  establishmentId: string,
  bookingId: string,
): Promise<Booking> =>
  request<Booking>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}`,
  );

export const fetchMyBooking = (bookingId: string): Promise<Booking> =>
  request<Booking>(`/me/bookings/${encodeURIComponent(bookingId)}`);

export function fetchEstablishmentBookings(
  establishmentId: string,
  query: BookingListQuery = {},
): Promise<PaginatedBookings> {
  return request<PaginatedBookings>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings`,
    {
      params: {
        status: query.status,
        spaceId: query.spaceId,
        playerId: query.playerId,
        date: query.date,
        limit: query.limit,
        cursor: query.cursor,
      },
    },
  );
}

/** Recorre cursor hasta traer todas las páginas (reportes, dashboard). */
export async function fetchAllEstablishmentBookings(
  establishmentId: string,
  query: Omit<BookingListQuery, 'cursor' | 'limit'> = {},
): Promise<Booking[]> {
  const items: Booking[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await fetchEstablishmentBookings(establishmentId, {
      ...query,
      cursor,
      limit: BOOKINGS_LIST_MAX_LIMIT,
    });
    items.push(...page.items);
    if (!page.hasMore || !page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return items;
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
      data: { status },
    },
  );
}
