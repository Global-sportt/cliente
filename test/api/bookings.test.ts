import {
  sampleData,
  makeId,
  makeRequestResponse,
  makeMockResolvedValueOnceResponse,
  mockFindEstablishmentBookingInList,
  makeRequestResponse2,
  makeMockResolvedValueOnceResponse2,
  makeRequestResponse3,
  makeConfirmedFetchEstablishmentBookings,
  mockUpdateBookingStatus,
  mockUpdateBookingStatus2,
  makeRequestResponse4,
  makeConfirmedFetchMyBookings,
  makeRequestResponse5,
  makeConfirmedList,
} from './mocks/bookings.mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request, requestForCurrentSession } = vi.hoisted(() => ({
  request: vi.fn(),
  requestForCurrentSession: vi.fn(),
}));

vi.mock('../../src/api/client', () => ({
  request,
  requestForCurrentSession,
}));

import {
  fetchAllEstablishmentBookings,
  fetchEstablishmentBookings,
  fetchMyBookings,
  findEstablishmentBookingInList,
  myBookingKeys,
  normalizePaginatedBookings,
  updateBookingStatus,
} from '../../src/api/bookings';

describe('bookings API', () => {
  beforeEach(() => {
    request.mockReset();
    requestForCurrentSession.mockReset();
    requestForCurrentSession.mockImplementation((url, config) =>
      request(url as string, config as never) as Promise<never>,
    );
  });

  it('normaliza un array legacy como una sola página', () => {
    const row = makeId() as never;
    expect(normalizePaginatedBookings([row])).toEqual({
      items: [row],
      nextCursor: null,
      hasMore: false,
    });
  });

  it('encuentra una reserva recorriendo páginas', async () => {
    request
      .mockResolvedValueOnce(makeRequestResponse())
      .mockResolvedValueOnce(makeMockResolvedValueOnceResponse());

    const found = await findEstablishmentBookingInList(mockFindEstablishmentBookingInList, sampleData.target);
    expect(found?.id).toBe('target');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('fetchAllEstablishmentBookings agrega todas las páginas', async () => {
    request
      .mockResolvedValueOnce(makeRequestResponse2())
      .mockResolvedValueOnce(makeMockResolvedValueOnceResponse2());

    const rows = await fetchAllEstablishmentBookings(mockFindEstablishmentBookingInList);
    expect(rows.map((row) => row.id)).toEqual(['a', 'b']);
  });

  it('lista reservas con params', async () => {
    request.mockResolvedValue(makeRequestResponse3());
    await fetchEstablishmentBookings(mockFindEstablishmentBookingInList, makeConfirmedFetchEstablishmentBookings());
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings',
      expect.objectContaining({
        params: expect.objectContaining({
          status: 'confirmed',
          date: '2026-01-01',
          limit: 8,
          cursor: 'abc',
        }),
      }),
    );
  });

  it('actualiza estado con PATCH', async () => {
    request.mockResolvedValue(makeId());
    await updateBookingStatus(mockFindEstablishmentBookingInList, mockUpdateBookingStatus, mockUpdateBookingStatus2);
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/b1/status',
      expect.objectContaining({
        method: 'PATCH',
        data: { status: 'cancelled' },
      }),
    );
    // La escritura va atada a la sesión: un 401 tardío no se aplica bajo otra.
    expect(requestForCurrentSession).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/b1/status',
      expect.objectContaining({ method: 'PATCH' }),
    );
  });
});
describe('reservas propias del jugador', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('consulta /me/bookings con el filtro y el cursor', async () => {
    request.mockResolvedValue(makeRequestResponse4());

    const page = await fetchMyBookings(makeConfirmedFetchMyBookings());

    expect(request).toHaveBeenCalledWith('/me/bookings', {
      params: { status: 'confirmed', limit: 5, cursor: 'c1' },
    });
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBe('n2');
  });

  it('normaliza el array legacy de /me/bookings', async () => {
    request.mockResolvedValue(makeRequestResponse5());

    await expect(fetchMyBookings()).resolves.toEqual({
      items: [{ id: 'b1' }],
      nextCursor: null,
      hasMore: false,
    });
  });

  it('la clave de caché de mis reservas incluye la consulta', () => {
    expect(myBookingKeys.list(makeConfirmedList())).toEqual([
      'me',
      'bookings',
      'list',
      { status: 'confirmed' },
    ]);
  });
});
