export const PAYMENT_REMINDER_COOLDOWN_MS = 4 * 60 * 60 * 1000;

export function paymentReminderNextAllowedAt(
  lastReminderAt: string | null | undefined,
): Date | null {
  if (!lastReminderAt) return null;
  return new Date(new Date(lastReminderAt).getTime() + PAYMENT_REMINDER_COOLDOWN_MS);
}

export function canSendPaymentReminder(
  lastReminderAt: string | null | undefined,
  now = Date.now(),
): boolean {
  const next = paymentReminderNextAllowedAt(lastReminderAt);
  return !next || next.getTime() <= now;
}

export function formatReminderCooldownLabel(nextAllowedAt: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('es-CO', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(nextAllowedAt);
  } catch {
    return nextAllowedAt.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  }
}