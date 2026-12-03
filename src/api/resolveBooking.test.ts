import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
const { paymentFlowMockEnabled, mockGetBooking, seedDemoBookingForPublicPay } = vi.hoisted(
  () => ({
    paymentFlowMockEnabled: vi.fn(() => false),
    mockGetBooking: vi.fn(),
    seedDemoBookingForPublicPay: vi.fn(),
  }),
);

vi.mock('./client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./client')>();
  return { ...actual, request };
});
vi.mock('../mocks/paymentFlowMock', () => ({
  paymentFlowMockEnabled,
  mockGetBooking,
  seedDemoBookingForPublicPay,
  MOCK_DEMO_BOOKING_ID: 'demo-id',
  MOCK_ESTABLISHMENT_ID: 'est-demo',
}));

import { ApiError } from './client';
import {
  resolveBookingForPayment,
  resolveEstablishmentBooking,
  resolvePublicBookingForPayment,
} from './resolveBooking';

const booking = { id: 'b1', status: 'pending_payment' };

describe('resolveBooking', () => {
  beforeEach(() => {
    request.mockReset();
    paymentFlowMockEnabled.mockReturnValue(false);
    mockGetBooking.mockReset();
  });

  it('resolveEstablishmentBooking usa listado tras 404', async () => {
    request
      .mockRejectedValueOnce(
        new ApiError(404, { status: 404, code: 'NOT_FOUND', message: 'nf' }),
      )
      .mockResolvedValueOnce([booking]);

    const row = await resolveEstablishmentBooking('est-1', 'b1');
    expect(row).toEqual(booking);
    expect(request).toHaveBeenNthCalledWith(
      2,
      '/establishments/est-1/bookings',
      expect.any(Object),
    );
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
    request.mockResolvedValueOnce(booking);
    const row = await resolveBookingForPayment('b1', null);
    expect(row).toEqual(booking);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('/me/bookings/b1');
  });

  it('resolveBookingForPayment cae en /me tras 404 de sede', async () => {
    request
      .mockRejectedValueOnce(
        new ApiError(404, { status: 404, code: 'NOT_FOUND', message: 'nf' }),
      )
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(booking);

    const row = await resolveBookingForPayment('b1', 'est-1');
    expect(row).toEqual(booking);
    expect(request).toHaveBeenLastCalledWith('/me/bookings/b1');
  });
});