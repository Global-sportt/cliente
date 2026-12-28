import {
  sampleData,
  booking,
  makeHttp200Booking,
  makeHttp200Items,
  makeNotFoundError,
  mockResolveEstablishmentBooking,
  makeHttp200Items2,
  makePermissionDeniedError,
  makeNetworkError,
  makeHttp200Items3,
} from './mocks/resolveBooking.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from './mocks/testTransport.mock';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const { paymentFlowMockEnabled, mockGetBooking, seedDemoBookingForPublicPay } = vi.hoisted(
  () => ({
    paymentFlowMockEnabled: vi.fn(() => false),
    mockGetBooking: vi.fn(),
    seedDemoBookingForPublicPay: vi.fn(),
  }),
);

vi.mock('../../src/mocks/paymentFlow', () => ({
  paymentFlowMock: () =>
    (paymentFlowMockEnabled()
      ? {
          mockGetBooking,
          seedDemoBookingForPublicPay,
          MOCK_DEMO_BOOKING_ID: initialStateData.MOCK_DEMO_BOOKING_ID,
          MOCK_ESTABLISHMENT_ID: initialStateData.MOCK_ESTABLISHMENT_ID,
        }
      : null),
}));

import { ApiError } from '../../src/api/client';
import {
  resolveBookingForPayment,
  resolveEstablishmentBooking,
  resolvePublicBookingForPayment,
} from '../../src/api/resolveBooking';

let transport: ReturnType<typeof installTransport>;

describe('resolveBooking', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    paymentFlowMockEnabled.mockReturnValue(false);
    mockGetBooking.mockReset();
    transport = installTransport(() => (makeHttp200Booking()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('resolveEstablishmentBooking usa listado tras 404', async () => {
    transport.setHandler((config) => {
      if (config.url === '/establishments/est-1/bookings') {
        return makeHttp200Items();
      }
      return makeNotFoundError();
    });

    const row = await resolveEstablishmentBooking(mockResolveEstablishmentBooking, sampleData.b1Id);
    expect(row).toEqual(booking);
    expect(transport.requests.map((request) => request.url)).toEqual([
      '/establishments/est-1/bookings/b1',
      '/establishments/est-1/bookings',
    ]);
  });

  it('resolvePublicBookingForPayment en mock usa seed demo', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    mockGetBooking.mockReturnValue(undefined);
    seedDemoBookingForPublicPay.mockReturnValue(booking);

    const row = await resolvePublicBookingForPayment(sampleData.demoId);
    expect(row).toBe(booking);
    expect(seedDemoBookingForPublicPay).toHaveBeenCalled();
  });

  it('resolveBookingForPayment sin sede usa solo /me', async () => {
    const row = await resolveBookingForPayment(sampleData.b1Id, null);
    expect(row).toEqual(booking);
    expect(transport.requests).toHaveLength(1);
    expect(transport.requests[0].url).toBe('/me/bookings/b1');
  });

  it('resolveBookingForPayment cae en /me tras 404 de sede', async () => {
    transport.setHandler((config) => {
      if (config.url === '/me/bookings/b1') return makeHttp200Booking();
      if (config.url === '/establishments/est-1/bookings') {
        return makeHttp200Items2();
      }
      return makeNotFoundError();
    });

    const row = await resolveBookingForPayment(sampleData.b1Id, mockResolveEstablishmentBooking);
    expect(row).toEqual(booking);
    expect(transport.requests.at(-1)!.url).toBe('/me/bookings/b1');
  });

  it('solo el 404 activa el fallback: 403 y red se propagan', async () => {
    transport.setHandler(() => (makePermissionDeniedError()));
    await expect(resolveEstablishmentBooking(mockResolveEstablishmentBooking, sampleData.b1Id)).rejects.toBeInstanceOf(ApiError);
    expect(transport.requests).toHaveLength(1);

    transport.setHandler(() => (makeNetworkError()));
    await expect(resolveEstablishmentBooking(mockResolveEstablishmentBooking, sampleData.b1Id)).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });

  it('propaga el 404 cuando el listado de la sede tampoco trae la reserva', async () => {
    transport.setHandler((config) => {
      if (config.url === '/establishments/est-1/bookings') {
        return makeHttp200Items3();
      }
      return makeNotFoundError();
    });

    await expect(resolveEstablishmentBooking(mockResolveEstablishmentBooking, sampleData.b1Id)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('usa el mock habilitado antes de consultar la API', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    mockGetBooking.mockReturnValue(booking);

    const publicRow = await resolvePublicBookingForPayment(sampleData.b1Id);
    const paymentRow = await resolveBookingForPayment(sampleData.b1Id, mockResolveEstablishmentBooking);

    expect(publicRow).toBe(booking);
    expect(paymentRow).toBe(booking);
    expect(transport.requests).toHaveLength(0);
  });
});
