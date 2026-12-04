export const PAYMENT_LINK_EMAIL_COOLDOWN_MS = 4 * 60 * 60 * 1000;

export function paymentLinkEmailNextAllowedAt(
  lastSentAt: string | null | undefined,
): Date | null {
  if (!lastSentAt) return null;
  return new Date(new Date(lastSentAt).getTime() + PAYMENT_LINK_EMAIL_COOLDOWN_MS);
}

export function canSendPaymentLinkEmail(
  lastSentAt: string | null | undefined,
  now = Date.now(),
): boolean {
  const next = paymentLinkEmailNextAllowedAt(lastSentAt);
  return !next || next.getTime() <= now;
}