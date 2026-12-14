import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from './testTransport';

const {
  paymentFlowMockEnabled,
  mockGetBooking,
  mockGetBookingWithPlayerContact,
} = vi.hoisted(() => ({
  paymentFlowMockEnabled: vi.fn(),
  mockGetBooking: vi.fn(),
  mockGetBookingWithPlayerContact: vi.fn(),
}));

vi.mock('../mocks/paymentFlow', () => ({
  paymentFlowMock: () =>
    (paymentFlowMockEnabled()
      ? { mockGetBooking, mockGetBookingWithPlayerContact }
      : null),
}));

import { fetchBookingWithPlayerContact } from './bookingWithPlayerContact';

let transport: ReturnType<typeof installTransport>;

describe('bookingWithPlayerContact API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    paymentFlowMockEnabled.mockReturnValue(false);
    mockGetBooking.mockReset();
    mockGetBookingWithPlayerContact.mockReset();
    transport = installTransport(() => ({
      status: 200,
      data: { id: 'b1', playerPhone: '3001112233' },
    }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('consulta el endpoint with-player-contact por el cliente real', async () => {
    const row = await fetchBookingWithPlayerContact('est-1', 'b1');
    expect(transport.requests.at(-1)!.url).toBe(
      '/establishments/est-1/bookings/b1/with-player-contact',
    );
    expect(row.playerPhone).toBe('3001112233');
  });

  it('usa el mock local cuando el flujo demo está activo', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    mockGetBooking.mockReturnValue({ id: 'b1' });
    mockGetBookingWithPlayerContact.mockReturnValue({
      id: 'b1',
      playerPhone: '+57 300 000 0000',
    });
    await expect(fetchBookingWithPlayerContact('est-1', 'b1')).resolves.toEqual({
      id: 'b1',
      playerPhone: '+57 300 000 0000',
    });
    expect(transport.requests).toHaveLength(0);
    expect(mockGetBookingWithPlayerContact).toHaveBeenCalledWith('b1');
  });

  it('normaliza 401, 403, red y timeout', async () => {
    transport.setHandler(() => ({
      status: 401,
      data: { status: 401, code: 'UNAUTHENTICATED', message: 'no' },
    }));
    await expect(fetchBookingWithPlayerContact('est-1', 'b1')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
    });

    transport.setHandler(() => ({
      status: 403,
      data: { status: 403, code: 'PERMISSION_DENIED', message: 'no' },
    }));
    await expect(fetchBookingWithPlayerContact('est-1', 'b1')).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
    });

    transport.setHandler(() => ({ error: 'network' }));
    await expect(fetchBookingWithPlayerContact('est-1', 'b1')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    transport.setHandler(() => ({ error: 'timeout' }));
    await expect(fetchBookingWithPlayerContact('est-1', 'b1')).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    });
  });
});
