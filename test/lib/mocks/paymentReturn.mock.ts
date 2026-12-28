export const bookingId = '00000000-0000-4000-8000-000000000001';

export const mockIsBookingId = 'https://evil.example/reservas/1';

export const makeConfirmedPaymentReturnState = () => ({ status: 'confirmed' as const, paymentMethod: 'card' as const });

export const makeCheckedInPaymentReturnState = () => ({ status: 'checked_in' as const, paymentMethod: 'card' as const });

export const makePendingPaymentPaymentReturnState = () => ({ status: 'pending_payment' as const, paymentMethod: 'card' as const });

export const makeExpiredPaymentReturnState = () => ({ status: 'expired' as const, paymentMethod: 'card' as const });

export const makeCancelledPaymentReturnState = () => ({ status: 'cancelled' as const, paymentMethod: 'card' as const });

export const makeConfirmedPaymentReturnState2 = () => ({ status: 'confirmed' as const, paymentMethod: 'cash' as const });

export const makeNoShowPaymentReturnState = () => ({ status: 'no_show' as const, paymentMethod: 'card' as const });

export const sampleData = {
  noEsUuid: 'no-es-uuid',
  isBookingIdInput: '../../etc/passwd',
  paid: 'paid',
  pending: 'pending',
  unavailable: 'unavailable',
  otraCosa: 'otra-cosa',
} as const;
