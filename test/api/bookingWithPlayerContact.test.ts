import {
  makeHttp200Id,
  mockEstablishmentId,
  mockFetchBookingWithPlayerContact,
  makeMockGetBookingResponse,
  makeMockGetBookingWithPlayerContactResponse,
  makeUnauthenticatedError,
  makePermissionDeniedError,
  makeNetworkError,
  makeTimeoutError,
} from './mocks/bookingWithPlayerContact.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from './mocks/testTransport.mock';

const {
  paymentFlowMockEnabled,
  mockGetBooking,
  mockGetBookingWithPlayerContact,
} = vi.hoisted(() => ({
  paymentFlowMockEnabled: vi.fn(),
  mockGetBooking: vi.fn(),
  mockGetBookingWithPlayerContact: vi.fn(),
}));

vi.mock('../../src/mocks/paymentFlow', () => ({
  paymentFlowMock: () =>
    (paymentFlowMockEnabled()
      ? { mockGetBooking, mockGetBookingWithPlayerContact }
      : null),
}));

import { fetchBookingWithPlayerContact } from '../../src/api/bookingWithPlayerContact';

let transport: ReturnType<typeof installTransport>;

describe('bookingWithPlayerContact API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    paymentFlowMockEnabled.mockReturnValue(false);
    mockGetBooking.mockReset();
    mockGetBookingWithPlayerContact.mockReset();
    transport = installTransport(() => (makeHttp200Id()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('consulta el endpoint with-player-contact por el cliente real', async () => {
    const row = await fetchBookingWithPlayerContact(mockEstablishmentId, mockFetchBookingWithPlayerContact);
    expect(transport.requests.at(-1)!.url).toBe(
      '/establishments/est-1/bookings/b1/with-player-contact',
    );
    expect(row.playerPhone).toBe('3001112233');
  });

  it('usa el mock local cuando el flujo demo está activo', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    mockGetBooking.mockReturnValue(makeMockGetBookingResponse());
    mockGetBookingWithPlayerContact.mockReturnValue(makeMockGetBookingWithPlayerContactResponse());
    await expect(fetchBookingWithPlayerContact(mockEstablishmentId, mockFetchBookingWithPlayerContact)).resolves.toEqual({
      id: 'b1',
      playerPhone: '+57 300 000 0000',
    });
    expect(transport.requests).toHaveLength(0);
    expect(mockGetBookingWithPlayerContact).toHaveBeenCalledWith('b1');
  });

  it('normaliza 401, 403, red y timeout', async () => {
    transport.setHandler(() => (makeUnauthenticatedError()));
    await expect(fetchBookingWithPlayerContact(mockEstablishmentId, mockFetchBookingWithPlayerContact)).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
    });

    transport.setHandler(() => (makePermissionDeniedError()));
    await expect(fetchBookingWithPlayerContact(mockEstablishmentId, mockFetchBookingWithPlayerContact)).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
    });

    transport.setHandler(() => (makeNetworkError()));
    await expect(fetchBookingWithPlayerContact(mockEstablishmentId, mockFetchBookingWithPlayerContact)).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    transport.setHandler(() => (makeTimeoutError()));
    await expect(fetchBookingWithPlayerContact(mockEstablishmentId, mockFetchBookingWithPlayerContact)).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    });
  });
});
