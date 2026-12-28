import { sampleData, mockDate, mockDate2, mockDate3, mockDate4, mockDate5 } from './mocks/paymentReminderCooldown.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canSendPaymentReminder,
  formatReminderCooldownLabel,
  paymentReminderNextAllowedAt,
} from '../../src/lib/paymentReminderCooldown';

describe('paymentReminderCooldown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(mockDate));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('permite recordatorio si no hubo envío previo', () => {
    expect(canSendPaymentReminder(null)).toBe(true);
    expect(paymentReminderNextAllowedAt(null)).toBeNull();
  });

  it('respeta el cooldown y se desbloquea en el límite', () => {
    const last = new Date(mockDate2).toISOString();
    expect(canSendPaymentReminder(last)).toBe(false);
    const next = paymentReminderNextAllowedAt(last);
    expect(next?.toISOString()).toBe('2026-12-01T14:00:00.000Z');
    expect(
      canSendPaymentReminder(last, new Date(mockDate3).getTime()),
    ).toBe(false);
    expect(
      canSendPaymentReminder(last, new Date(mockDate4).getTime()),
    ).toBe(true);
  });

  it('formatReminderCooldownLabel usa la hora de Bogotá', () => {
    const label = formatReminderCooldownLabel(
      new Date(mockDate5),
      sampleData.americaBogota,
    );
    expect(label).toBe('09:30');
  });
});