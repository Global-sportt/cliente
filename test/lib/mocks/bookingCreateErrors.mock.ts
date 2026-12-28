export const makeCardPaymentTotalRequiredError = () => ({
  status: 422,
  code: 'CARD_PAYMENT_TOTAL_REQUIRED' as const,
  message: 'El total a cobrar con tarjeta debe ser mayor que cero.',
});

export const makeSlotTakenError = () => ({
  status: 409,
  code: 'SLOT_TAKEN' as const,
  message: 'La franja ya está ocupada.',
});
