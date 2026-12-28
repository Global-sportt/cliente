import {
  makePendingPaymentStatus,
  mockFetchBookingTransferInstructions,
  makeBookingNotPayableByTransferError,
  makePendingPaymentMockGetBookingResponse,
} from './mocks/bookingTransferInstructions.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from './mocks/testTransport.mock';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const { paymentFlowMockEnabled, mockGetBooking } = vi.hoisted(() => ({
  paymentFlowMockEnabled: vi.fn(),
  mockGetBooking: vi.fn(),
}));

vi.mock('../../src/mocks/paymentFlow', () => ({
  paymentFlowMock: () =>
    (paymentFlowMockEnabled()
      ? { mockGetBooking, MOCK_TRANSFER_KEY: initialStateData.MOCK_TRANSFER_KEY }
      : null),
}));

import { fetchBookingTransferInstructions } from '../../src/api/bookingTransferInstructions';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
  paymentFlowMockEnabled.mockReturnValue(false);
  mockGetBooking.mockReset();
  transport = installTransport(() => (makePendingPaymentStatus()));
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('llave de transferencia de una reserva', () => {
  it('consulta el endpoint del jugador dueño', async () => {
    const instructions = await fetchBookingTransferInstructions(mockFetchBookingTransferInstructions);

    expect(transport.requests.at(-1)!.url).toBe(
      '/me/bookings/b1/transfer-instructions',
    );
    expect(instructions.transferKey).toBe('llave-demo-1234');
    expect(instructions.totalMinor).toBe('4500000');
  });

  it('no inventa la llave cuando la API responde 409', async () => {
    transport.setHandler(() => (makeBookingNotPayableByTransferError()));

    await expect(fetchBookingTransferInstructions(mockFetchBookingTransferInstructions)).rejects.toMatchObject({
      status: 409,
      code: 'BOOKING_NOT_PAYABLE_BY_TRANSFER',
    });
  });

  it('en modo demo completa la llave desde la reserva local', async () => {
    paymentFlowMockEnabled.mockReturnValue(true);
    mockGetBooking.mockReturnValue(makePendingPaymentMockGetBookingResponse());

    await expect(fetchBookingTransferInstructions(mockFetchBookingTransferInstructions)).resolves.toMatchObject({
      bookingId: 'b1',
      transferKey: 'DEMO-LLAVE-0001',
    });
    expect(transport.requests).toHaveLength(0);
  });
});
