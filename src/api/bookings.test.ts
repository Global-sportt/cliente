import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

import {
  fetchEstablishmentBookings,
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