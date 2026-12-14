import { assertPaginatedContinuation } from './paginatedList';
import { request, requestForCurrentSession } from './client';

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
  /** Extensión de `/me/bookings/:id` (contrato §7); opcional hasta el rollout. */
  establishment?: { id: string; name: string; timezone: string };
  space?: { id: string; name: string };
  paymentStatus?: 'pending' | 'paid' | 'refunded' | 'not_required';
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
  requestForCurrentSession<Booking>(
    `/me/bookings/${encodeURIComponent(bookingId)}`,
  );

export const myBookingKeys = {
  list: (query: BookingListQuery = {}) => ['me', 'bookings', 'list', query] as const,
};

/**
 * `GET /me/bookings`: solo las reservas del jugador autenticado, paginadas.
 * Se usa para lanzar una convocatoria desde una reserva propia.
 */
export async function fetchMyBookings(
  query: BookingListQuery = {},
): Promise<PaginatedBookings> {
  const raw = await requestForCurrentSession<unknown>('/me/bookings', {
    params: {
      status: query.status,
      limit: query.limit,
      cursor: query.cursor,
    },
  });
  return normalizePaginatedBookings(raw);
}

/** Acepta la respuesta paginada nueva o un array legacy (rollout/rollback de API). */
export function normalizePaginatedBookings(data: unknown): PaginatedBookings {
  if (Array.isArray(data)) {
    return { items: data, nextCursor: null, hasMore: false };
  }
  if (data && typeof data === 'object' && 'items' in data) {
    const page = data as PaginatedBookings;
    return {
      items: Array.isArray(page.items) ? page.items : [],
      nextCursor: page.nextCursor ?? null,
      hasMore: Boolean(page.hasMore),
    };
  }
  return { items: [], nextCursor: null, hasMore: false };
}

export async function fetchEstablishmentBookings(
  establishmentId: string,
  query: BookingListQuery = {},
): Promise<PaginatedBookings> {
  const raw = await request<unknown>(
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
  return normalizePaginatedBookings(raw);
}

/** Busca una reserva recorriendo páginas hasta encontrarla (o agotar el cursor). */
export async function findEstablishmentBookingInList(
  establishmentId: string,
  bookingId: string,
  query: Omit<BookingListQuery, 'cursor' | 'limit'> = {},
): Promise<Booking | undefined> {
  let cursor: string | undefined;
  const seenCursors = new Set<string | undefined>();

  for (;;) {
    if (seenCursors.has(cursor)) break;
    seenCursors.add(cursor);

    const page = await fetchEstablishmentBookings(establishmentId, {
      ...query,
      cursor,
      limit: BOOKINGS_LIST_MAX_LIMIT,
    });
    const found = page.items.find((item) => item.id === bookingId);
    if (found) return found;
    assertPaginatedContinuation(page);
    if (!page.hasMore || !page.nextCursor) break;
    cursor = page.nextCursor;
  }

  return undefined;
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
    assertPaginatedContinuation(page);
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
  return requestForCurrentSession<Booking>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}/status`,
    {
      method: 'PATCH',
      data: { status },
    },
  );
}
