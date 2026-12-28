import {
  sampleData,
  sampleBooking,
  makeRequestResponse,
  mockEstablishmentId,
  makeTenantBookingsInput,
  makeMockOnly,
  makePendingPaymentMockTenantBookingsResponse,
  makeConfirmedFetchTenantBookings,
  makeTenantBookingsInput2,
  mockFetchTenantBookings,
  makeTenantBookingInput,
  mockIdemId,
  mockBookingId,
  mockUpdateBookingStatus,
  mockIdemId2,
  mockUpdateBookingStatus2,
  mockFetchAgenda,
  mockFetchDayCloses,
} from './mocks/venue.mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request, requestForCurrentSession, paymentFlowMockEnabled, mockTenantBookings } = vi.hoisted(() => ({
  request: vi.fn(),
  requestForCurrentSession: vi.fn(),
  paymentFlowMockEnabled: vi.fn(() => false),
  mockTenantBookings: vi.fn(() => [] as import('../../src/api/venue').Booking[]),
}));

vi.mock('../../src/api/client', () => ({
  request,
  requestForCurrentSession,
}));

vi.mock('../../src/mocks/paymentFlow', () => ({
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
} from '../../src/api/venue';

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
    request.mockResolvedValue(makeRequestResponse());
    await fetchTenantBookings(mockEstablishmentId, makeTenantBookingsInput());
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings',
      expect.objectContaining({ params: expect.objectContaining({ playerId: 'p1' }) }),
    );
  });

  it('fetchTenantBookings mezcla reservas mock en desarrollo', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    const remote = [sampleBooking()];
    const mockOnly = makeMockOnly();
    request.mockResolvedValue({ items: remote, nextCursor: null, hasMore: false });
    mockTenantBookings.mockReturnValue(mockOnly);
    const rows = await fetchTenantBookings(mockEstablishmentId);
    expect(mockTenantBookings).toHaveBeenCalledWith('est-1');
    expect(rows.map((row) => row.id).sort()).toEqual(['bk-mock', 'bk-remote']);
  });

  it('fetchTenantBookings filtra también las filas mock', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    request.mockResolvedValue(makeRequestResponse());
    mockTenantBookings.mockReturnValue(makePendingPaymentMockTenantBookingsResponse());

    const confirmed = await fetchTenantBookings(mockEstablishmentId, makeConfirmedFetchTenantBookings());
    expect(confirmed.map((row) => row.id).sort()).toEqual(['bogota-feb', 'confirmed']);

    const march = await fetchTenantBookings(
      mockEstablishmentId,
      makeTenantBookingsInput2(),
      mockFetchTenantBookings,
    );
    expect(march.map((row) => row.id)).toEqual(['pending', 'confirmed']);

    const all = await fetchTenantBookings(mockEstablishmentId);
    expect(all).toHaveLength(3);
  });

  it('fetchTenantBookings cae al mock si la API falla', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    const mockOnly = [sampleBooking()];
    request.mockRejectedValue(new Error('offline'));
    mockTenantBookings.mockReturnValue(mockOnly);
    const rows = await fetchTenantBookings(mockEstablishmentId);
    expect(rows).toEqual(mockOnly);
  });

  it('POST booking con body en data', async () => {
    await createTenantBooking(
      mockEstablishmentId,
      makeTenantBookingInput(),
      mockIdemId,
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
    await updateBookingStatus(mockEstablishmentId, mockBookingId, mockUpdateBookingStatus);
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/bk-1/status',
      expect.objectContaining({ method: 'PATCH', data: { status: 'confirmed' } }),
    );
  });

  it('las escrituras de reserva viajan atadas a la sesión que las inicia', async () => {
    // Un 401 tardío no puede aplicar la respuesta bajo la cuenta nueva.
    await createTenantBooking(
      mockEstablishmentId,
      makeTenantBookingInput(),
      mockIdemId2,
    );
    expect(requestForCurrentSession).toHaveBeenCalledWith(
      '/establishments/est-1/bookings',
      expect.objectContaining({ method: 'POST' }),
    );

    await updateBookingStatus(mockEstablishmentId, mockBookingId, mockUpdateBookingStatus2);
    expect(requestForCurrentSession).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/bk-1/status',
      expect.objectContaining({ method: 'PATCH' }),
    );
    // `request` se usa aquí solo como doble de resolución; lo que prueba el
    // binding es que la llamada entró por la variante con sesión.
  });

  it('las consultas siguen siendo lecturas sin versión de sesión', async () => {
    await fetchTenantBookings(mockEstablishmentId);
    await fetchAgenda(mockEstablishmentId, mockFetchAgenda);

    expect(request).toHaveBeenCalledTimes(2);
    expect(requestForCurrentSession).not.toHaveBeenCalled();
  });

  it('agenda, clientes, membresías y cierres de día', async () => {
    await fetchAgenda(mockEstablishmentId, mockFetchAgenda);
    expect(request).toHaveBeenCalledWith('/establishments/est-1/agenda', {
      params: { date: '2026-01-01' },
    });

    await fetchCustomers(mockEstablishmentId, sampleData.fetchCustomersValue);
    expect(request).toHaveBeenCalledWith('/establishments/est-1/customers', {
      params: { limit: 25 },
    });

    await fetchMemberships(mockEstablishmentId);
    expect(request).toHaveBeenCalledWith('/establishments/est-1/memberships');

    await fetchDayCloses(mockEstablishmentId, mockFetchAgenda, mockFetchDayCloses);
    expect(request).toHaveBeenCalledWith('/establishments/est-1/day-closes', {
      params: { from: '2026-01-01', to: '2026-01-31' },
    });
  });

  it('cierra y reabre un día', async () => {
    await closeDay(mockEstablishmentId, mockFetchAgenda);
    expect(request).toHaveBeenCalledWith('/establishments/est-1/day-closes', {
      method: 'POST',
      data: { date: '2026-01-01' },
    });

    await reopenDay(mockEstablishmentId, mockFetchAgenda);
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/day-closes/2026-01-01/reopen',
      { method: 'POST' },
    );
  });
});