import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request, requestForCurrentSession, paymentFlowMockEnabled, mockTenantBookings } = vi.hoisted(() => ({
  request: vi.fn(),
  requestForCurrentSession: vi.fn(),
  paymentFlowMockEnabled: vi.fn(() => false),
  mockTenantBookings: vi.fn(() => [] as import('./venue').Booking[]),
}));

vi.mock('./client', () => ({
  request,
  requestForCurrentSession,
}));

vi.mock('../mocks/paymentFlow', () => ({
  paymentFlowMock: () =>
    (paymentFlowMockEnabled() ? { mockTenantBookings } : null),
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

const sampleBooking = (): import('./venue').Booking => ({
  id: 'bk-remote',
  publicCode: 'GS-R',
  establishmentId: 'est-1',
  spaceId: 's1',
  playerId: 'p1',
  createdByUserId: 'p1',
  startsAt: '2026-01-01T10:00:00.000Z',
  endsAt: '2026-01-01T11:00:00.000Z',
  status: 'pending_payment',
  paymentMethod: 'card',
  totalMinor: '1',
  currency: 'COP',
  expiresAt: null,
  createdAt: '',
  updatedAt: '',
});

describe('venue API', () => {
  beforeEach(() => {
    request.mockReset();
    request.mockResolvedValue({});
    // Las mutaciones con sesión van por `requestForCurrentSession`; en estas
    // pruebas de contrato se resuelven con el mismo doble.
    requestForCurrentSession.mockReset();
    requestForCurrentSession.mockImplementation((url, config) =>
      request(url as string, config as never) as Promise<never>,
    );
    paymentFlowMockEnabled.mockReturnValue(false);
    mockTenantBookings.mockReset();
  });

  it('GET bookings con query en params', async () => {
    request.mockResolvedValue({ items: [], nextCursor: null, hasMore: false });
    await fetchTenantBookings('est-1', { playerId: 'p1' });
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings',
      expect.objectContaining({ params: expect.objectContaining({ playerId: 'p1' }) }),
    );
  });

  it('fetchTenantBookings mezcla reservas mock en desarrollo', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    const remote = [sampleBooking()];
    const mockOnly = [{ ...sampleBooking(), id: 'bk-mock' }];
    request.mockResolvedValue({ items: remote, nextCursor: null, hasMore: false });
    mockTenantBookings.mockReturnValue(mockOnly);
    const rows = await fetchTenantBookings('est-1');
    expect(mockTenantBookings).toHaveBeenCalledWith('est-1');
    expect(rows.map((row) => row.id).sort()).toEqual(['bk-mock', 'bk-remote']);
  });

  it('fetchTenantBookings filtra también las filas mock', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    request.mockResolvedValue({ items: [], nextCursor: null, hasMore: false });
    mockTenantBookings.mockReturnValue([
      {
        ...sampleBooking(),
        id: 'pending',
        status: 'pending_payment',
        startsAt: '2026-03-01T15:00:00.000Z',
        endsAt: '2026-03-01T16:00:00.000Z',
      },
      {
        ...sampleBooking(),
        id: 'confirmed',
        status: 'confirmed',
        startsAt: '2026-03-01T16:00:00.000Z',
        endsAt: '2026-03-01T17:00:00.000Z',
      },
      {
        ...sampleBooking(),
        id: 'bogota-feb',
        status: 'confirmed',
        startsAt: '2026-03-01T02:00:00.000Z',
        endsAt: '2026-03-01T03:00:00.000Z',
      },
    ]);

    const confirmed = await fetchTenantBookings('est-1', { status: 'confirmed' });
    expect(confirmed.map((row) => row.id).sort()).toEqual(['bogota-feb', 'confirmed']);

    const march = await fetchTenantBookings(
      'est-1',
      { date: '2026-03-01' },
      'America/Bogota',
    );
    expect(march.map((row) => row.id)).toEqual(['pending', 'confirmed']);

    const all = await fetchTenantBookings('est-1');
    expect(all).toHaveLength(3);
  });

  it('fetchTenantBookings cae al mock si la API falla', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    const mockOnly = [sampleBooking()];
    request.mockRejectedValue(new Error('offline'));
    mockTenantBookings.mockReturnValue(mockOnly);
    const rows = await fetchTenantBookings('est-1');
    expect(rows).toEqual(mockOnly);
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

  it('las escrituras de reserva viajan atadas a la sesión que las inicia', async () => {
    // Un 401 tardío no puede aplicar la respuesta bajo la cuenta nueva.
    await createTenantBooking(
      'est-1',
      {
        spaceId: 's1',
        playerId: 'p1',
        paymentMethod: 'cash',
        startsAt: 'a',
        endsAt: 'b',
      },
      'idem-2',
    );
    expect(requestForCurrentSession).toHaveBeenCalledWith(
      '/establishments/est-1/bookings',
      expect.objectContaining({ method: 'POST' }),
    );

    await updateBookingStatus('est-1', 'bk-1', 'cancelled');
    expect(requestForCurrentSession).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/bk-1/status',
      expect.objectContaining({ method: 'PATCH' }),
    );
    // `request` se usa aquí solo como doble de resolución; lo que prueba el
    // binding es que la llamada entró por la variante con sesión.
  });

  it('las consultas siguen siendo lecturas sin versión de sesión', async () => {
    await fetchTenantBookings('est-1');
    await fetchAgenda('est-1', '2026-01-01');

    expect(request).toHaveBeenCalledTimes(2);
    expect(requestForCurrentSession).not.toHaveBeenCalled();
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