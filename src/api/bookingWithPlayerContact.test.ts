import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

const {
  paymentFlowMockEnabled,
  mockGetBookingWithPlayerContact,
} = vi.hoisted(() => ({
  paymentFlowMockEnabled: vi.fn(),
  mockGetBookingWithPlayerContact: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

vi.mock('../mocks/paymentFlowMock', () => ({
  paymentFlowMockEnabled,
  mockGetBookingWithPlayerContact,
}));

import { fetchBookingWithPlayerContact } from './bookingWithPlayerContact';

describe('bookingWithPlayerContact API', () => {
  beforeEach(() => {
    request.mockReset();
    paymentFlowMockEnabled.mockReturnValue(false);
    mockGetBookingWithPlayerContact.mockReset();
  });

  it('consulta el endpoint with-player-contact', async () => {
    request.mockResolvedValue({ id: 'b1', playerPhone: '3001112233' });
    await fetchBookingWithPlayerContact('est-1', 'b1');
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-1/bookings/b1/with-player-contact',
    );
  });

  it('usa el mock local cuando el flujo demo está activo', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    mockGetBookingWithPlayerContact.mockReturnValue({
      id: 'b1',
      playerPhone: '+57 300 000 0000',
    });
    await expect(fetchBookingWithPlayerContact('est-1', 'b1')).resolves.toEqual({
      id: 'b1',
      playerPhone: '+57 300 000 0000',
    });
    expect(request).not.toHaveBeenCalled();
    expect(mockGetBookingWithPlayerContact).toHaveBeenCalledWith('b1');
  });
});