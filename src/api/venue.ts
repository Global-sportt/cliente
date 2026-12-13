import { upsertBookings } from '../dashboard/bookingList';
import { dateInTimeZone } from '../dashboard/venueTime';
import { paymentFlowMock } from '../mocks/paymentFlow';
import { fetchAllEstablishmentBookings } from './bookings';
import { request, requestForCurrentSession } from './client';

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
  /** Descuento aplicado por el servidor, si la reserva usó un código. */
  discountCode?: string | null;
  discountPercent?: number | null;
  discountMinor?: string;
  currency: string;
  expiresAt: string | null;
  lastPaymentReminderAt?: string | null;
  lastPaymentLinkEmailAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTenantBookingInput {
  spaceId: string;
  playerId: string;
  paymentMethod: PaymentMethod;
  startsAt: string;
  endsAt: string;
  /** Código de descuento de la sede; el servidor valida y aplica el porcentaje. */
  discountCode?: string;
}

export interface ListBookingsQuery {
  status?: BookingStatus;
  spaceId?: string;
  playerId?: string;
  date?: string;
  limit?: number;
  cursor?: string;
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
  phone?: string | null;
  /** Cuando la API lo exponga; usado para ubicar reservas pendientes. */
  nationalId?: string | null;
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
  /** Turnos agregados al cierre (los que la sede tenía ese día). */
  shiftsCount: number;
  /** Total cobrado en turnos, en unidades menores como string. */
  shiftsTotalMinor: string;
  /** Ajustes manuales de esos turnos (pueden ser negativos). */
  shiftAdjustmentsMinor: string;
  /** Turnos que seguían abiertos al cerrar el día. */
  openShiftsCount: number;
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

function matchesMockQuery(
  booking: Booking,
  query: ListBookingsQuery,
  timeZone: string,
): boolean {
  if (query.status && booking.status !== query.status) return false;
  if (query.spaceId && booking.spaceId !== query.spaceId) return false;
  if (query.playerId && booking.playerId !== query.playerId) return false;
  if (query.date && dateInTimeZone(timeZone, new Date(booking.startsAt)) !== query.date) {
    return false;
  }
  return true;
}

export function fetchTenantBookings(
  establishmentId: string,
  query: ListBookingsQuery = {},
  timeZone = 'America/Bogota',
): Promise<Booking[]> {
  const fetchRemote = () => fetchAllEstablishmentBookings(establishmentId, query);

  const flowMock = paymentFlowMock();
  if (!flowMock) {
    return fetchRemote();
  }

  const mockRows = () =>
    flowMock.mockTenantBookings(establishmentId).filter((booking) =>
      matchesMockQuery(booking, query, timeZone),
    );
  const mergeMock = (rows: Booking[]) => upsertBookings(rows, mockRows());

  return fetchRemote()
    .then((rows) => (rows.length > 0 ? mergeMock(rows) : mockRows()))
    .catch(() => mockRows());
}

export function createTenantBooking(
  establishmentId: string,
  input: CreateTenantBookingInput,
  idempotencyKey: string,
): Promise<Booking> {
  // Alta de reserva con sesión: si la cuenta cambió mientras la API respondía
  // (401 tardío), la respuesta se descarta en vez de pintar una reserva ajena.
  return requestForCurrentSession<Booking>(tenantPath(establishmentId, '/bookings'), {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    data: {
      spaceId: input.spaceId,
      playerId: input.playerId,
      paymentMethod: input.paymentMethod,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      ...(input.discountCode ? { discountCode: input.discountCode } : {}),
    },
  });
}

export function updateBookingStatus(
  establishmentId: string,
  bookingId: string,
  status: BookingStatus,
): Promise<Booking> {
  return requestForCurrentSession<Booking>(
    tenantPath(
      establishmentId,
      `/bookings/${encodeURIComponent(bookingId)}/status`,
    ),
    {
      method: 'PATCH',
      data: { status },
    },
  );
}

export function fetchAgenda(
  establishmentId: string,
  date: string,
): Promise<Agenda> {
  return request<Agenda>(tenantPath(establishmentId, '/agenda'), {
    params: { date },
  });
}

export function fetchCustomers(
  establishmentId: string,
  limit = 100,
): Promise<EstablishmentCustomer[]> {
  return request<EstablishmentCustomer[]>(
    tenantPath(establishmentId, '/customers'),
    { params: { limit } },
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
  return request<DayClose[]>(tenantPath(establishmentId, '/day-closes'), {
    params: { from, to },
  });
}

export function closeDay(
  establishmentId: string,
  date: string,
  options: { overrideOpenShifts?: boolean } = {},
): Promise<DayClose> {
  // El override es explícito: sin la opción el cuerpo solo lleva la fecha y la
  // API responde 409 DAY_HAS_OPEN_SHIFTS si quedan turnos abiertos.
  const data: { date: string; overrideOpenShifts?: boolean } = { date };
  if (options.overrideOpenShifts === true) data.overrideOpenShifts = true;

  return request<DayClose>(tenantPath(establishmentId, '/day-closes'), {
    method: 'POST',
    data,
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
