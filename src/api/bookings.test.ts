import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request, requestForCurrentSession } = vi.hoisted(() => ({
  request: vi.fn(),
  requestForCurrentSession: vi.fn(),
}));

vi.mock('./client', () => ({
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
} from './bookings';

describe('bookings API', () => {
  beforeEach(() => {
    request.mockReset();
    requestForCurrentSession.mockReset();
    requestForCurrentSession.mockImplementation((url, config) =>
      request(url as string, config as never) as Promise<never>,
    );
  });

  it('normaliza un array legacy como una sola página', () => {
    const row = { id: 'b1' } as never;
    expect(normalizePaginatedBookings([row])).toEqual({
      items: [row],
      nextCursor: null,
      hasMore: false,
    });
  });

  it('encuentra una reserva recorriendo páginas', async () => {
    request
      .mockResolvedValueOnce({
        items: [{ id: 'other' }],
        nextCursor: 'page-2',
        hasMore: true,
      })
      .mockResolvedValueOnce({
        items: [{ id: 'target', publicCode: 'BK-T' }],
        nextCursor: null,
        hasMore: false,
      });

    const found = await findEstablishmentBookingInList('est-1', 'target');
    expect(found?.id).toBe('target');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('fetchAllEstablishmentBookings agrega todas las páginas', async () => {
    request
      .mockResolvedValueOnce({
        items: [{ id: 'a' }],
        nextCursor: 'c2',
        hasMore: true,
      })
      .mockResolvedValueOnce({
        items: [{ id: 'b' }],
        nextCursor: null,
        hasMore: false,
      });

    const rows = await fetchAllEstablishmentBookings('est-1');
    expect(rows.map((row) => row.id)).toEqual(['a', 'b']);
  });

  it('lista reservas con params', async () => {
    request.mockResolvedValue({ items: [], nextCursor: null, hasMore: false });
    await fetchEstablishmentBookings('est-1', {
      status: 'confirmed',
      date: '2026-01-01',
      limit: 8,
      cursor: 'abc',
    });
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
    request.mockResolvedValue({ id: 'b1' });
    await updateBookingStatus('est-1', 'b1', 'cancelled');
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
    request.mockResolvedValue({ items: [{ id: 'b1' }], nextCursor: 'n2', hasMore: true });

    const page = await fetchMyBookings({ status: 'confirmed', limit: 5, cursor: 'c1' });

    expect(request).toHaveBeenCalledWith('/me/bookings', {
      params: { status: 'confirmed', limit: 5, cursor: 'c1' },
    });
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBe('n2');
  });

  it('normaliza el array legacy de /me/bookings', async () => {
    request.mockResolvedValue([{ id: 'b1' }]);

    await expect(fetchMyBookings()).resolves.toEqual({
      items: [{ id: 'b1' }],
      nextCursor: null,
      hasMore: false,
    });
  });

  it('la clave de caché de mis reservas incluye la consulta', () => {
    expect(myBookingKeys.list({ status: 'confirmed' })).toEqual([
      'me',
      'bookings',
      'list',
      { status: 'confirmed' },
    ]);
  });
});
