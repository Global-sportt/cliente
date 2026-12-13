import type { BookingStatus, PaymentMethod } from '../api/venue';

/**
 * Qué pago exige una reserva antes de poder confirmarse.
 *
 * - `card`: solo la pasarela confirma; el panel no puede adelantar el estado.
 * - `transfer`: el jugador paga a la llave de la sede; el personal confirma al
 *   verla.
 * - `cash`: se cobra al llegar; el personal confirma al recibirlo.
 * - `none`: la reserva ya no está pendiente de pago.
 */
export type PaymentRequirement = 'none' | 'card' | 'transfer' | 'cash';

export interface PaymentSubject {
  status: BookingStatus;
  paymentMethod?: PaymentMethod | null;
}

export function paymentRequirement(subject: PaymentSubject): PaymentRequirement {
  if (subject.status !== 'pending_payment') return 'none';
  switch (subject.paymentMethod) {
    case 'card':
      return 'card';
    case 'transfer':
      return 'transfer';
    case 'cash':
      return 'cash';
    default:
      return 'none';
  }
}

/**
 * Estados que el panel puede ofrecer. Con tarjeta pendiente no se ofrece
 * `confirmed`: confirmar sin el cobro acreditaría una reserva sin pagar.
 */
export function nextStatusesRequiringPayment(
  subject: PaymentSubject,
  next: readonly BookingStatus[],
): BookingStatus[] {
  if (paymentRequirement(subject) !== 'card') return [...next];
  return next.filter((status) => status !== 'confirmed');
}

export const PAYMENT_REQUIREMENT_LABEL: Record<PaymentRequirement, string> = {
  none: '',
  card: 'Pago con tarjeta pendiente',
  transfer: 'Transferencia pendiente',
  cash: 'Cobro en efectivo pendiente',
};

export const PAYMENT_REQUIREMENT_HINT: Record<PaymentRequirement, string> = {
  none: '',
  card: 'La reserva se confirma cuando la pasarela aprueba el pago: usa el enlace de pago o el cobro con tarjeta.',
  transfer:
    'Confirma la reserva cuando el jugador envíe la transferencia a la llave de la sede.',
  cash: 'Confirma la reserva cuando recibas el efectivo.',
};

/** La llave de transferencias solo se muestra en una reserva por transferir. */
export function showsTransferKey(subject: PaymentSubject): boolean {
  return paymentRequirement(subject) === 'transfer';
}
