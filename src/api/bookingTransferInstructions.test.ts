import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from './testTransport';

const { paymentFlowMockEnabled, mockGetBooking } = vi.hoisted(() => ({
  paymentFlowMockEnabled: vi.fn(),
  mockGetBooking: vi.fn(),
}));

vi.mock('../mocks/paymentFlow', () => ({
  paymentFlowMock: () =>
    (paymentFlowMockEnabled()
      ? { mockGetBooking, MOCK_TRANSFER_KEY: 'DEMO-LLAVE-0001' }
      : null),
}));

import { fetchBookingTransferInstructions } from './bookingTransferInstructions';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
  paymentFlowMockEnabled.mockReturnValue(false);
  mockGetBooking.mockReset();
  transport = installTransport(() => ({
    status: 200,
    data: {
      bookingId: 'b1',
      publicCode: 'BK-1',
      paymentMethod: 'transfer',
      status: 'pending_payment',
      totalMinor: '4500000',
      currency: 'COP',
      expiresAt: '2026-12-05T15:30:00.000Z',
      transferKey: 'llave-demo-1234',
    },
  }));
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('llave de transferencia de una reserva', () => {
  it('consulta el endpoint del jugador dueño', async () => {
    const instructions = await fetchBookingTransferInstructions('b1');

    expect(transport.requests.at(-1)!.url).toBe(
      '/me/bookings/b1/transfer-instructions',
    );
    expect(instructions.transferKey).toBe('llave-demo-1234');
    expect(instructions.totalMinor).toBe('4500000');
  });

  it('no inventa la llave cuando la API responde 409', async () => {
    transport.setHandler(() => ({
      status: 409,
      data: {
        status: 409,
        code: 'BOOKING_NOT_PAYABLE_BY_TRANSFER',
        message: 'La reserva no se paga por transferencia.',
      },
    }));

    await expect(fetchBookingTransferInstructions('b1')).rejects.toMatchObject({
      status: 409,
      code: 'BOOKING_NOT_PAYABLE_BY_TRANSFER',
    });
  });

  it('en modo demo completa la llave desde la reserva local', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    mockGetBooking.mockReturnValue({
      id: 'b1',
      publicCode: 'BK-1',
      paymentMethod: 'transfer',
      status: 'pending_payment',
      totalMinor: '4500000',
      currency: 'COP',
      expiresAt: null,
    });

    await expect(fetchBookingTransferInstructions('b1')).resolves.toMatchObject({
      bookingId: 'b1',
      transferKey: 'DEMO-LLAVE-0001',
    });
    expect(transport.requests).toHaveLength(0);
  });
});
