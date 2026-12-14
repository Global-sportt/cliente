import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import type { Booking, PaginatedBookings } from './bookings';
import {
  findMyPendingPayableBooking,
  findVenuePaymentBooking,
  isPayablePendingBooking,
  MY_PENDING_BOOKING_MAX_PAGES,
  MY_PENDING_BOOKING_PAGE_SIZE,
} from './myPendingBooking';

function booking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'b1',
    publicCode: 'ABC123',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'player-1',
    createdByUserId: 'player-1',
    startsAt: '2026-12-20T15:00:00.000Z',
    endsAt: '2026-12-20T16:00:00.000Z',
    status: 'pending_payment',
    paymentMethod: 'card',
    totalMinor: '120000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-13T12:00:00.000Z',
    updatedAt: '2026-12-13T12:00:00.000Z',
    ...overrides,
  };
}

function page(
  items: Booking[],
  overrides: Partial<PaginatedBookings> = {},
): PaginatedBookings {
  return { items, nextCursor: null, hasMore: false, ...overrides };
}

describe('isPayablePendingBooking', () => {
  it('exige la misma sede, pago pendiente y tarjeta', () => {
    expect(isPayablePendingBooking(booking(), 'est-1')).toBe(true);
    expect(isPayablePendingBooking(booking(), 'est-2')).toBe(false);
    expect(isPayablePendingBooking(booking({ status: 'confirmed' }), 'est-1')).toBe(
      false,
    );
    expect(
      isPayablePendingBooking(booking({ paymentMethod: 'transfer' }), 'est-1'),
    ).toBe(false);
    expect(isPayablePendingBooking(booking(), '')).toBe(false);
  });
});

describe('findMyPendingPayableBooking', () => {
  it('solo devuelve una reserva de esa sede y pide el filtro al servidor', async () => {
    const fetchPage = vi.fn(async () =>
      page([
        booking({ id: 'otra-sede', establishmentId: 'est-9' }),
        booking({ id: 'transferencia', paymentMethod: 'transfer' }),
        booking({ id: 'buscada' }),
      ]),
    );

    await expect(
      findMyPendingPayableBooking('est-1', fetchPage),
    ).resolves.toMatchObject({ id: 'buscada' });
    expect(fetchPage).toHaveBeenCalledWith({
      status: 'pending_payment',
      limit: MY_PENDING_BOOKING_PAGE_SIZE,
      cursor: undefined,
    });
  });

  it('devuelve null cuando no hay reservas pendientes en la sede', async () => {
    const fetchPage = vi.fn(async () =>
      page([booking({ establishmentId: 'est-2' })]),
    );

    await expect(findMyPendingPayableBooking('est-1', fetchPage)).resolves.toBeNull();
  });

  it('recorre como máximo MY_PENDING_BOOKING_MAX_PAGES y corta cursores repetidos', async () => {
    let call = 0;
    const fetchPage = vi.fn(async () => {
      call += 1;
      return page([booking({ id: `b-${call}`, establishmentId: 'est-9' })], {
        nextCursor: 'mismo',
        hasMore: true,
      });
    });

    await expect(findMyPendingPayableBooking('est-1', fetchPage)).resolves.toBeNull();
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(fetchPage.mock.calls.length).toBeLessThanOrEqual(
      MY_PENDING_BOOKING_MAX_PAGES,
    );
  });

  it('sin sede no consulta el API', async () => {
    const fetchPage = vi.fn();
    await expect(findMyPendingPayableBooking('', fetchPage)).resolves.toBeNull();
    expect(fetchPage).not.toHaveBeenCalled();
  });
});

describe('findVenuePaymentBooking', () => {
  it('trata 401/403/404 como «sin reserva» para no filtrar datos', async () => {
    for (const status of [401, 403, 404]) {
      const error = new ApiError(status, {
        status,
        code: 'ERROR',
        message: 'sin acceso',
      });
      const fetchPage = vi.fn(async () => {
        throw error;
      });

      await expect(
        findVenuePaymentBooking('est-1', fetchPage),
      ).resolves.toBeNull();
    }
  });

  it('propaga otros fallos para que la consulta los reporte', async () => {
    const fetchPage = vi.fn(async () => {
      throw new ApiError(500, {
        status: 500,
        code: 'ERROR',
        message: 'caído',
      });
    });

    await expect(findVenuePaymentBooking('est-1', fetchPage)).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});
