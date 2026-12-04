import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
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

  it('respeta el cooldown y se desbloquea en el límite', () => {
    const last = new Date('2026-12-01T10:00:00.000Z').toISOString();
    expect(canSendPaymentReminder(last)).toBe(false);
    const next = paymentReminderNextAllowedAt(last);
    expect(next?.toISOString()).toBe('2026-12-01T14:00:00.000Z');
    expect(
      canSendPaymentReminder(last, new Date('2026-12-01T13:59:59.999Z').getTime()),
    ).toBe(false);
    expect(
      canSendPaymentReminder(last, new Date('2026-12-01T14:00:00.000Z').getTime()),
    ).toBe(true);
  });

  it('formatReminderCooldownLabel usa la hora de Bogotá', () => {
    const label = formatReminderCooldownLabel(
      new Date('2026-12-01T14:30:00.000Z'),
      'America/Bogota',
    );
    expect(label).toBe('09:30');
  });
});