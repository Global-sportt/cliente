import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PAYMENT_REMINDER_COOLDOWN_MS,
  canSendPaymentReminder,
  formatReminderCooldownLabel,
  paymentReminderNextAllowedAt,
} from './paymentReminderCooldown';

describe('paymentReminderCooldown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('permite recordatorio si no hubo envío previo', () => {
    expect(canSendPaymentReminder(null)).toBe(true);
    expect(paymentReminderNextAllowedAt(null)).toBeNull();
  });

  it('respeta el cooldown de cuatro horas', () => {
    const last = new Date('2026-12-01T10:00:00.000Z').toISOString();
    expect(canSendPaymentReminder(last)).toBe(false);
    const next = paymentReminderNextAllowedAt(last);
    expect(next?.getTime()).toBe(
      new Date('2026-12-01T10:00:00.000Z').getTime() + PAYMENT_REMINDER_COOLDOWN_MS,
    );
  });

  it('formatReminderCooldownLabel devuelve hora en es-CO', () => {
    const label = formatReminderCooldownLabel(
      new Date('2026-12-01T14:30:00.000Z'),
      'America/Bogota',
    );
    expect(label).toMatch(/\d{2}:\d{2}/);
  });
});