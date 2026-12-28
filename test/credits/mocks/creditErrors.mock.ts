export const makeBookingNotCreditableError = () => ({
  status: 409,
  code: 'BOOKING_NOT_CREDITABLE' as const,
  message: 'La reserva ya está cobrada con tarjeta; no deja saldo pendiente.',
  details: { reason: 'CARD_PAYMENT_ALREADY_PAID' as const },
});

export const makeBookingNotCreditableError2 = () => ({
  status: 409,
  code: 'BOOKING_NOT_CREDITABLE' as const,
  message: 'La reserva no tiene un valor cobrable.',
});
