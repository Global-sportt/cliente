export const makePendingPaymentStatus = () => ({
  status: 200,
  data: {
    bookingId: 'b1',
    publicCode: 'BK-1',
    paymentMethod: 'transfer' as const,
    status: 'pending_payment' as const,
    totalMinor: '4500000',
    currency: 'COP' as const,
    expiresAt: '2026-12-05T15:30:00.000Z',
    transferKey: 'llave-demo-1234',
  },
});

export const mockFetchBookingTransferInstructions = 'b1';

export const makeBookingNotPayableByTransferError = () => ({
  status: 409,
  data: {
    status: 409,
    code: 'BOOKING_NOT_PAYABLE_BY_TRANSFER' as const,
    message: 'La reserva no se paga por transferencia.',
  },
});

export const makePendingPaymentMockGetBookingResponse = () => ({
  id: 'b1',
  publicCode: 'BK-1',
  paymentMethod: 'transfer' as const,
  status: 'pending_payment' as const,
  totalMinor: '4500000',
  currency: 'COP' as const,
  expiresAt: null,
});
