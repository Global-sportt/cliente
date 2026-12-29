import {
  sampleData,
  booking,
  page,
  mockIsPayablePendingBooking,
  mockIsPayablePendingBooking2,
  makeConfirmedBooking,
  makeBooking,
  makePage,
  makePage2,
  mockEstablishmentId,
  makePage3,
  makeStatusCases,
  mockCode,
  makeErrorError,
} from './mocks/myPendingBooking.mock';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/client';

import {
  findMyPendingPayableBooking,
  findVenuePaymentBooking,
  isPayablePendingBooking,
  MY_PENDING_BOOKING_MAX_PAGES,
  MY_PENDING_BOOKING_PAGE_SIZE,
} from '../../src/api/myPendingBooking';

describe('isPayablePendingBooking', () => {
  it('exige la misma sede, pago pendiente y tarjeta', () => {
    expect(isPayablePendingBooking(booking(), mockIsPayablePendingBooking)).toBe(true);
    expect(isPayablePendingBooking(booking(), mockIsPayablePendingBooking2)).toBe(false);
    expect(isPayablePendingBooking(booking(makeConfirmedBooking()), mockIsPayablePendingBooking)).toBe(
      false,
    );
    expect(
      isPayablePendingBooking(booking(makeBooking()), mockIsPayablePendingBooking),
    ).toBe(false);
    expect(isPayablePendingBooking(booking(), sampleData.emptyText)).toBe(false);
  });
});

describe('findMyPendingPayableBooking', () => {
  it('solo devuelve una reserva de esa sede y pide el filtro al servidor', async () => {
    const fetchPage = vi.fn(async () =>
      page(makePage()),
    );

    await expect(
      findMyPendingPayableBooking(mockIsPayablePendingBooking, fetchPage),
    ).resolves.toMatchObject({ id: 'buscada' });
    expect(fetchPage).toHaveBeenCalledWith({
      status: 'pending_payment',
      limit: MY_PENDING_BOOKING_PAGE_SIZE,
      cursor: undefined,
    });
  });

  it('devuelve null cuando no hay reservas pendientes en la sede', async () => {
    const fetchPage = vi.fn(async () =>
      page(makePage2()),
    );

    await expect(findMyPendingPayableBooking(mockIsPayablePendingBooking, fetchPage)).resolves.toBeNull();
  });

  it('recorre como máximo MY_PENDING_BOOKING_MAX_PAGES y corta cursores repetidos', async () => {
    let call = 0;
    const fetchPage = vi.fn(async () => {
      call += 1;
      return page([booking({ id: `b-${call}`, establishmentId: mockEstablishmentId })], makePage3());
    });

    await expect(findMyPendingPayableBooking(mockIsPayablePendingBooking, fetchPage)).resolves.toBeNull();
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(fetchPage.mock.calls.length).toBeLessThanOrEqual(
      MY_PENDING_BOOKING_MAX_PAGES,
    );
  });

  it('sin sede no consulta el API', async () => {
    const fetchPage = vi.fn();
    await expect(findMyPendingPayableBooking(sampleData.emptyText, fetchPage)).resolves.toBeNull();
    expect(fetchPage).not.toHaveBeenCalled();
  });
});

describe('findVenuePaymentBooking', () => {
  it('trata 401/403/404 como «sin reserva» para no filtrar datos', async () => {
    for (const status of makeStatusCases()) {
      const error = new ApiError(status, {
        status,
        code: mockCode,
        message: sampleData.message,
      });
      const fetchPage = vi.fn(async () => {
        throw error;
      });

      await expect(
        findVenuePaymentBooking(mockIsPayablePendingBooking, fetchPage),
      ).resolves.toBeNull();
    }
  });

  it('propaga otros fallos para que la consulta los reporte', async () => {
    const fetchPage = vi.fn(async () => {
      throw new ApiError(500, makeErrorError());
    });

    await expect(findVenuePaymentBooking(mockIsPayablePendingBooking, fetchPage)).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});
