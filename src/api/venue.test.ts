import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

import {
  closeDay,
  createTenantBooking,
  fetchAgenda,
  fetchCustomers,
  fetchDayCloses,
  fetchMemberships,
  fetchTenantBookings,
  reopenDay,
  updateBookingStatus,
} from './venue';

describe('venue API', () => {
  beforeEach(() => {
    request.mockReset();
    request.mockResolvedValue({});
  });

  it('GET bookings con query en params', async () => {
    await fetchTenantBookings('est-1', { playerId: 'p1' });
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings',
      expect.objectContaining({ params: expect.objectContaining({ playerId: 'p1' }) }),
    );
  });

  it('POST booking con body en data', async () => {
    await createTenantBooking(
      'est-1',
      {
        spaceId: 's1',
        playerId: 'p1',
        paymentMethod: 'cash',
        startsAt: 'a',
        endsAt: 'b',
      },
      'idem-1',
    );
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings',
      expect.objectContaining({
        method: 'POST',
        data: expect.objectContaining({ spaceId: 's1' }),
        headers: { 'Idempotency-Key': 'idem-1' },
      }),
    );
  });

  it('PATCH estado de reserva', async () => {
    await updateBookingStatus('est-1', 'bk-1', 'confirmed');
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/bk-1/status',
      expect.objectContaining({ method: 'PATCH', data: { status: 'confirmed' } }),
    );
  });

  it('agenda, clientes, membresías y cierres de día', async () => {
    await fetchAgenda('est-1', '2026-01-01');
    expect(request).toHaveBeenCalledWith('/establishments/est-1/agenda', {
      params: { date: '2026-01-01' },
    });

    await fetchCustomers('est-1', 25);
    expect(request).toHaveBeenCalledWith('/establishments/est-1/customers', {
      params: { limit: 25 },
    });

    await fetchMemberships('est-1');
    expect(request).toHaveBeenCalledWith('/establishments/est-1/memberships');

    await fetchDayCloses('est-1', '2026-01-01', '2026-01-31');
    expect(request).toHaveBeenCalledWith('/establishments/est-1/day-closes', {
      params: { from: '2026-01-01', to: '2026-01-31' },
    });
  });

  it('cierra y reabre un día', async () => {
    await closeDay('est-1', '2026-01-01');
    expect(request).toHaveBeenCalledWith('/establishments/est-1/day-closes', {
      method: 'POST',
      data: { date: '2026-01-01' },
    });

    await reopenDay('est-1', '2026-01-01');
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/day-closes/2026-01-01/reopen',
      { method: 'POST' },
    );
  });
});