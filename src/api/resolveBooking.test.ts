import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from './testTransport';

const { paymentFlowMockEnabled, mockGetBooking, seedDemoBookingForPublicPay } = vi.hoisted(
  () => ({
    paymentFlowMockEnabled: vi.fn(() => false),
    mockGetBooking: vi.fn(),
    seedDemoBookingForPublicPay: vi.fn(),
  }),
);

vi.mock('../mocks/paymentFlow', () => ({
  paymentFlowMock: () =>
    (paymentFlowMockEnabled()
      ? {
          mockGetBooking,
          seedDemoBookingForPublicPay,
          MOCK_DEMO_BOOKING_ID: 'demo-id',
          MOCK_ESTABLISHMENT_ID: 'est-demo',
        }
      : null),
}));

import { ApiError } from './client';
import {
  resolveBookingForPayment,
  resolveEstablishmentBooking,
  resolvePublicBookingForPayment,
} from './resolveBooking';

const booking = { id: 'b1', status: 'pending_payment' };
let transport: ReturnType<typeof installTransport>;

describe('resolveBooking', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    paymentFlowMockEnabled.mockReturnValue(false);
    mockGetBooking.mockReset();
    transport = installTransport(() => ({ status: 200, data: booking }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('resolveEstablishmentBooking usa listado tras 404', async () => {
    transport.setHandler((config) => {
      if (config.url === '/establishments/est-1/bookings') {
        return {
          status: 200,
          data: { items: [booking], nextCursor: null, hasMore: false },
        };
      }
      return { status: 404, data: { status: 404, code: 'NOT_FOUND', message: 'nf' } };
    });

    const row = await resolveEstablishmentBooking('est-1', 'b1');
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

    const row = await resolvePublicBookingForPayment('demo-id');
    expect(row).toBe(booking);
    expect(seedDemoBookingForPublicPay).toHaveBeenCalled();
  });

  it('resolveBookingForPayment sin sede usa solo /me', async () => {
    const row = await resolveBookingForPayment('b1', null);
    expect(row).toEqual(booking);
    expect(transport.requests).toHaveLength(1);
    expect(transport.requests[0].url).toBe('/me/bookings/b1');
  });

  it('resolveBookingForPayment cae en /me tras 404 de sede', async () => {
    transport.setHandler((config) => {
      if (config.url === '/me/bookings/b1') return { status: 200, data: booking };
      if (config.url === '/establishments/est-1/bookings') {
        return {
          status: 200,
          data: { items: [], nextCursor: null, hasMore: false },
        };
      }
      return { status: 404, data: { status: 404, code: 'NOT_FOUND', message: 'nf' } };
    });

    const row = await resolveBookingForPayment('b1', 'est-1');
    expect(row).toEqual(booking);
    expect(transport.requests.at(-1)!.url).toBe('/me/bookings/b1');
  });

  it('solo el 404 activa el fallback: 403 y red se propagan', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: { status: 403, code: 'PERMISSION_DENIED', message: 'no' },
    }));
    await expect(resolveEstablishmentBooking('est-1', 'b1')).rejects.toBeInstanceOf(ApiError);
    expect(transport.requests).toHaveLength(1);

    transport.setHandler(() => ({ error: 'network' }));
    await expect(resolveEstablishmentBooking('est-1', 'b1')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });

  it('propaga el 404 cuando el listado de la sede tampoco trae la reserva', async () => {
    transport.setHandler((config) => {
      if (config.url === '/establishments/est-1/bookings') {
        return { status: 200, data: { items: [], nextCursor: null, hasMore: false } };
      }
      return { status: 404, data: { status: 404, code: 'NOT_FOUND', message: 'nf' } };
    });

    await expect(resolveEstablishmentBooking('est-1', 'b1')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('usa el mock habilitado antes de consultar la API', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    mockGetBooking.mockReturnValue(booking);

    const publicRow = await resolvePublicBookingForPayment('b1');
    const paymentRow = await resolveBookingForPayment('b1', 'est-1');

    expect(publicRow).toBe(booking);
    expect(paymentRow).toBe(booking);
    expect(transport.requests).toHaveLength(0);
  });
});
