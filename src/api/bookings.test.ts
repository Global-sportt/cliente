import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

import {
  fetchAllEstablishmentBookings,
  fetchEstablishmentBookings,
  findEstablishmentBookingInList,
  normalizePaginatedBookings,
  updateBookingStatus,
} from './bookings';

describe('bookings API', () => {
  beforeEach(() => {
    request.mockReset();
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
  });
});