import { describe, expect, it } from 'vitest';
import type { Booking } from '../api/venue';
import {
  bookingsForOperationsPanel,
  dedupeBookingsById,
  findPlayerPendingBooking,
  removeBookingById,
  upsertBookings,
} from './bookingList';

function booking(id: string, overrides: Partial<Booking> = {}): Booking {
  return {
    id,
    publicCode: `BK-${id}`,
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'player-1',
    createdByUserId: 'staff-1',
    startsAt: '2026-12-01T10:00:00.000Z',
    endsAt: '2026-12-01T11:00:00.000Z',
    status: 'confirmed',
    paymentMethod: 'cash',
    totalMinor: '10000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

describe('bookingList helpers', () => {
  it('dedupeBookingsById conserva la última versión por id', () => {
    const rows = dedupeBookingsById([
      booking('a', { status: 'confirmed' }),
      booking('a', { status: 'cancelled' }),
      booking('b'),
    ]);
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === 'a')?.status).toBe('cancelled');
  });

  it('upsertBookings fusiona y reemplaza por id', () => {
    const merged = upsertBookings(
      [booking('a'), booking('b')],
      [booking('b', { paymentMethod: 'card' }), booking('c')],
    );
    expect(merged.map((row) => row.id).sort()).toEqual(['a', 'b', 'c']);
    expect(merged.find((row) => row.id === 'b')?.paymentMethod).toBe('card');
  });

  it('findPlayerPendingBooking localiza pendientes del jugador', () => {
    const hit = findPlayerPendingBooking(
      [booking('1', { status: 'pending_payment', playerId: 'p1' }), booking('2')],
      'p1',
    );
    expect(hit?.id).toBe('1');
    expect(findPlayerPendingBooking([booking('2')], 'p1')).toBeUndefined();
  });

  it('bookingsForOperationsPanel omite canceladas', () => {
    const panel = bookingsForOperationsPanel([
      booking('1'),
      booking('2', { status: 'cancelled' }),
    ]);
    expect(panel).toHaveLength(1);
    expect(panel[0].id).toBe('1');
  });

  it('removeBookingById filtra por id', () => {
    const rows = removeBookingById([booking('1'), booking('2')], '1');
    expect(rows.map((row) => row.id)).toEqual(['2']);
  });
});