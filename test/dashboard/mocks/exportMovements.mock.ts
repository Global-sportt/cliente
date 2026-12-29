import type { PaymentLedgerEntry } from '../../../src/api/payments';
import type { Booking, EstablishmentCustomer } from '../../../src/api/venue';
import type { CourtItem } from '../../../src/dashboard/model';

export const courts = [
  {
    id: 'space-1',
    name: 'Cancha Fútbol 5',
    slug: 'futbol-5',
    sport: 'futbol5',
    surface: 'sintetica',
    priceMinor: '9000000',
  },
] as unknown as CourtItem[];

export const customers = [
  {
    id: 'player-1',
    displayName: 'Daniela Restrepo',
    email: 'daniela@mock.test',
    bookingsCount: 12,
    lastBookingAt: '2026-12-05T18:00:00.000Z',
  },
] as EstablishmentCustomer[];

function ledgerEntry(
  overrides: Partial<PaymentLedgerEntry> &
    Pick<PaymentLedgerEntry, 'status' | 'paymentMethod' | 'totalMinor'>,
): PaymentLedgerEntry {
  return {
    bookingId: 'b1',
    publicCode: 'BK1',
    espacio: { id: 's1', name: 'Cancha' },
    jugador: { id: 'u1', displayName: 'Ana' },
    startsAt: '2026-11-10T15:00:00.000Z',
    endsAt: '2026-11-10T16:00:00.000Z',
    // El ledger envía el descuento siempre (`'0'` sin código).
    discountMinor: '0',
    currency: 'COP',
    cancelledAt: null,
    ...overrides,
  };
}

export function booking(overrides: Partial<Booking>): Booking {
  return {
    id: 'b-1',
    publicCode: 'MCK-000001',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'player-1',
    createdByUserId: 'user-1',
    startsAt: '2026-12-05T23:30:00.000Z',
    endsAt: '2026-12-06T00:30:00.000Z',
    status: 'confirmed',
    paymentMethod: 'cash',
    totalMinor: '9000000',
    discountMinor: '0',
        currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    ...overrides,
  } as Booking;
}

export const makeConfirmedRecaudoSummaryFromLedger = () => ([
  {
    bookingId: 'b1',
    publicCode: 'BK1',
    espacio: { id: 's1', name: 'Cancha' },
    jugador: { id: 'u1', displayName: 'Ana' },
    startsAt: '2026-11-10T15:00:00.000Z',
    endsAt: '2026-11-10T16:00:00.000Z',
    status: 'confirmed' as const,
    paymentMethod: 'cash' as const,
    totalMinor: '10000',
    discountMinor: '0',
    currency: 'COP' as const,
    cancelledAt: null,
  },
  {
    bookingId: 'b2',
    publicCode: 'BK2',
    espacio: { id: 's1', name: 'Cancha' },
    jugador: { id: 'u2', displayName: null },
    startsAt: '2026-11-11T15:00:00.000Z',
    endsAt: '2026-11-11T16:00:00.000Z',
    status: 'cancelled' as const,
    paymentMethod: 'cash' as const,
    totalMinor: '5000',
    discountMinor: '0',
    currency: 'COP' as const,
    cancelledAt: '2026-11-09T12:00:00.000Z',
  },
]);

export const makeConfirmedRecaudoSummaryFromLedger2 = () => ([
  ledgerEntry({
    bookingId: 'cash-1',
    status: 'confirmed' as const,
    paymentMethod: 'cash' as const,
    totalMinor: '10000',
  }),
  ledgerEntry({
    bookingId: 'xfer-1',
    status: 'completed' as const,
    paymentMethod: 'transfer' as const,
    totalMinor: '20000',
  }),
  ledgerEntry({
    bookingId: 'card-1',
    status: 'checked_in' as const,
    paymentMethod: 'card' as const,
    totalMinor: '30000',
  }),
  ledgerEntry({
    bookingId: 'pend-1',
    status: 'pending_payment' as const,
    paymentMethod: 'cash' as const,
    totalMinor: '999900',
  }),
  ledgerEntry({
    bookingId: 'exp-1',
    status: 'expired' as const,
    paymentMethod: 'transfer' as const,
    totalMinor: '888800',
  }),
]);

export const makeConfirmedMovementRowsFromLedger = () => ([
  {
    bookingId: 'b1',
    publicCode: 'BK1',
    espacio: { id: 's1', name: 'Cancha Norte' },
    jugador: { id: 'u1', displayName: 'Ana' },
    startsAt: '2026-12-05T23:30:00.000Z',
    endsAt: '2026-12-06T00:30:00.000Z',
    status: 'confirmed' as const,
    paymentMethod: 'transfer' as const,
    totalMinor: '5000000',
    discountMinor: '0',
    currency: 'COP' as const,
    cancelledAt: null,
  },
]);

export const makeConfirmedMovementRowsFromLedger2 = () => ([
  {
    bookingId: 'b9',
    publicCode: 'BK9',
    espacio: { id: 's1', name: 'Cancha Norte' },
    jugador: { id: 'u9', displayName: 'Ana' },
    startsAt: '2026-12-05T23:30:00.000Z',
    endsAt: '2026-12-06T00:30:00.000Z',
    status: 'confirmed' as const,
    paymentMethod: 'cash' as const,
    totalMinor: '4500000',
    discountMinor: '500000',
    currency: 'COP' as const,
    cancelledAt: null,
  },
]);

export const makeIdAndCode = () => ({ id: 'old', code: 'MCK-1' as const, startsAt: '2026-12-01T15:00:00.000Z' });

export const makeBooking = () => ({ id: 'new', startsAt: '2026-12-09T15:00:00.000Z' });

export const makeMovementRows = () => ([booking({ playerId: 'player-x' })]);

export const makeLength = () => ({ length: 38 });

export const makeConfirmedMovementRows = () => ([
  booking({
    id: 'a',
    publicCode: 'A',
    startsAt: '2026-12-05T15:00:00.000Z',
    paymentMethod: 'cash' as const,
    status: 'confirmed' as const,
  }),
  booking({
    id: 'b',
    publicCode: 'B',
    startsAt: '2026-12-05T16:00:00.000Z',
    paymentMethod: 'cash' as const,
    status: 'cancelled' as const,
  }),
  booking({
    id: 'c',
    publicCode: 'C',
    startsAt: '2026-12-05T17:00:00.000Z',
    paymentMethod: 'card' as const,
    status: 'confirmed' as const,
  }),
  booking({
    id: 'd',
    publicCode: 'D',
    startsAt: '2026-12-06T15:00:00.000Z',
    paymentMethod: 'cash' as const,
    status: 'confirmed' as const,
  }),
]);

export const makeConfirmedFilterMovements = () => ({ date: '2026-12-05', payment: 'cash' as const, status: 'confirmed' as const });

export const makeFilterMovements = () => ({ payment: 'card' as const });

export const makeCancelledFilterMovements = () => ({ status: 'cancelled' as const });

export const makeFilterMovements2 = () => ({ date: '2026-12-07' });

export const makeMovementRows2 = () => ([booking({ totalMinor: '10050' })]);

export const mockBId = 'b-2';

export const mockPublicCode = 'MCK-2';

export const mockDownloadRecaudoXlsx = 'recaudo-club-2026-12-01-2026-12-05.xlsx';

export const sampleData = {
  americaBogota: 'America/Bogota',
  movimientosXlsx: 'movimientos.xlsx',
  total: 180000,
  total2: 90000,
} as const;
