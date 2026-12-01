import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

import {
  fetchEstablishmentBookings,
  updateBookingStatus,
} from './bookings';

describe('bookings API', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('lista reservas con params', async () => {
    request.mockResolvedValue([]);
    await fetchEstablishmentBookings('est-1', {
      status: 'confirmed',
      date: '2026-01-01',
    });
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings',
      expect.objectContaining({
        params: expect.objectContaining({
          status: 'confirmed',
          date: '2026-01-01',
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