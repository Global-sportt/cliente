import {
  sampleData,
  makeConfirmedDedupeBookingsById,
  makeUpsertBookings,
  makeUpsertBookings2,
  makePendingPaymentFindPlayerPendingBooking,
  makeFindPlayerPendingBooking,
  makeCancelledBookingsForOperationsPanel,
  makeRemoveBookingById,
} from './mocks/bookingList.mock';
import { describe, expect, it } from 'vitest';

import {
  bookingsForOperationsPanel,
  dedupeBookingsById,
  findPlayerPendingBooking,
  removeBookingById,
  upsertBookings,
} from '../../src/dashboard/bookingList';

describe('bookingList helpers', () => {
  it('dedupeBookingsById conserva la última versión por id', () => {
    const rows = dedupeBookingsById(makeConfirmedDedupeBookingsById());
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === 'a')?.status).toBe('cancelled');
  });

  it('upsertBookings fusiona y reemplaza por id', () => {
    const merged = upsertBookings(
      makeUpsertBookings(),
      makeUpsertBookings2(),
    );
    expect(merged.map((row) => row.id).sort()).toEqual(['a', 'b', 'c']);
    expect(merged.find((row) => row.id === 'b')?.paymentMethod).toBe('card');
  });

  it('findPlayerPendingBooking localiza pendientes del jugador', () => {
    const hit = findPlayerPendingBooking(
      makePendingPaymentFindPlayerPendingBooking(),
      sampleData.p1Id,
    );
    expect(hit?.id).toBe('1');
    expect(findPlayerPendingBooking(makeFindPlayerPendingBooking(), sampleData.p1Id)).toBeUndefined();
  });

  it('bookingsForOperationsPanel omite canceladas', () => {
    const panel = bookingsForOperationsPanel(makeCancelledBookingsForOperationsPanel());
    expect(panel).toHaveLength(1);
    expect(panel[0].id).toBe('1');
  });

  it('removeBookingById filtra por id', () => {
    const rows = removeBookingById(makeRemoveBookingById(), sampleData.removeBookingByIdInput);
    expect(rows.map((row) => row.id)).toEqual(['2']);
  });
});