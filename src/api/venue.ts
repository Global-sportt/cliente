import { request } from './client';

/**
 * Tenant booking contracts from the API.
 * Amounts stay as decimal strings of minor units. The establishment id travels
 * in the path; the create body must not repeat it.
 */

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
  totalMinor: string;
  currency: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTenantBookingInput {
  spaceId: string;
  playerId: string;
  paymentMethod: PaymentMethod;
  startsAt: string;
  endsAt: string;
}

export interface ListBookingsQuery {
  status?: BookingStatus;
  spaceId?: string;
  playerId?: string;
  date?: string;
}

export interface AgendaPlayer {
  id: string;
  displayName: string | null;
  email: string;
}

export interface AgendaBooking {
  id: string;
  publicCode: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  totalMinor: string;
  currency: string;
  player: AgendaPlayer;
  space: { id: string; name: string; slug: string };
}

export interface AgendaSpace {
  id: string;
  name: string;
  slug: string;
  bookings: AgendaBooking[];
}

export interface AgendaTotals {
  bookings: number;
  revenueMinor: string;
  byStatus: Record<BookingStatus, number>;
}

export interface Agenda {
  date: string;
  timezone: string;
  currency: string;
  spaces: AgendaSpace[];
  totals: AgendaTotals;
}

export interface EstablishmentCustomer {
  id: string;
  displayName: string | null;
  email: string;
  bookingsCount: number;
  lastBookingAt: string;
}

export interface MembershipUser {
  email: string;
  displayName: string | null;
}

export interface EstablishmentMembership {
  id: string;
  userId: string;
  establishmentId: string;
  status: string;
  user?: MembershipUser;
  groups: Array<{ slug: string; name: string }>;
}

export interface DayCloseSpaceTotal {
  spaceId: string;
  bookingsCount: number;
  noShowCount: number;
  totalMinor: string;
}

export interface DayClose {
  id: string;
  establishmentId: string;
  date: string;
  closedAt: string;
  closedByUserId: string;
  reopenedAt: string | null;
  reopenedByUserId: string | null;
  bookingsCount: number;
  noShowCount: number;
  cancelledCount: number;
  totalMinor: string;
  currency: string;
  spaceTotals: DayCloseSpaceTotal[];
}

export const venueKeys = {
  bookings: (establishmentId: string) => ['bookings', establishmentId] as const,
  agenda: (establishmentId: string, date: string) =>
    ['agenda', establishmentId, date] as const,
  customers: (establishmentId: string) => ['customers', establishmentId] as const,
  memberships: (establishmentId: string) =>
    ['memberships', establishmentId] as const,
  dayCloses: (establishmentId: string, from: string, to: string) =>
    ['day-closes', establishmentId, from, to] as const,
};

function tenantPath(establishmentId: string, suffix: string): string {
  return `/establishments/${encodeURIComponent(establishmentId)}${suffix}`;
}

export function fetchTenantBookings(
  establishmentId: string,
  query: ListBookingsQuery = {},
): Promise<Booking[]> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.spaceId) params.set('spaceId', query.spaceId);
  if (query.playerId) params.set('playerId', query.playerId);
  if (query.date) params.set('date', query.date);
  const search = params.toString();
  return request<Booking[]>(
    `${tenantPath(establishmentId, '/bookings')}${search ? `?${search}` : ''}`,
  );
}

export function createTenantBooking(
  establishmentId: string,
  input: CreateTenantBookingInput,
  idempotencyKey: string,
): Promise<Booking> {
  return request<Booking>(tenantPath(establishmentId, '/bookings'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({
      spaceId: input.spaceId,
      playerId: input.playerId,
      paymentMethod: input.paymentMethod,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
    }),
  });
}

export function updateBookingStatus(
  establishmentId: string,
  bookingId: string,
  status: BookingStatus,
): Promise<Booking> {
  return request<Booking>(
    tenantPath(
      establishmentId,
      `/bookings/${encodeURIComponent(bookingId)}/status`,
    ),
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  );
}

export function fetchAgenda(
  establishmentId: string,
  date: string,
): Promise<Agenda> {
  const params = new URLSearchParams({ date });
  return request<Agenda>(
    `${tenantPath(establishmentId, '/agenda')}?${params.toString()}`,
  );
}

export function fetchCustomers(
  establishmentId: string,
  limit = 100,
): Promise<EstablishmentCustomer[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  return request<EstablishmentCustomer[]>(
    `${tenantPath(establishmentId, '/customers')}?${params.toString()}`,
  );
}

export function fetchMemberships(
  establishmentId: string,
): Promise<EstablishmentMembership[]> {
  return request<EstablishmentMembership[]>(
    tenantPath(establishmentId, '/memberships'),
  );
}

export function fetchDayCloses(
  establishmentId: string,
  from: string,
  to: string,
): Promise<DayClose[]> {
  const params = new URLSearchParams({ from, to });
  return request<DayClose[]>(
    `${tenantPath(establishmentId, '/day-closes')}?${params.toString()}`,
  );
}

export function closeDay(
  establishmentId: string,
  date: string,
): Promise<DayClose> {
  return request<DayClose>(tenantPath(establishmentId, '/day-closes'), {
    method: 'POST',
    body: JSON.stringify({ date }),
  });
}

export function reopenDay(
  establishmentId: string,
  date: string,
): Promise<DayClose> {
  return request<DayClose>(
    tenantPath(establishmentId, `/day-closes/${encodeURIComponent(date)}/reopen`),
    { method: 'POST' },
  );
}
