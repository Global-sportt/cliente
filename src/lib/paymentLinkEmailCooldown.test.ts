import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PAYMENT_LINK_EMAIL_COOLDOWN_MS,
  canSendPaymentLinkEmail,
  paymentLinkEmailNextAllowedAt,
} from './paymentLinkEmailCooldown';

describe('paymentLinkEmailCooldown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('permite enviar si nunca se envió', () => {
    expect(canSendPaymentLinkEmail(null)).toBe(true);
    expect(paymentLinkEmailNextAllowedAt(null)).toBeNull();
  });

  it('bloquea dentro del cooldown de cuatro horas', () => {
    const sentAt = new Date('2026-12-01T10:30:00.000Z').toISOString();
    expect(canSendPaymentLinkEmail(sentAt)).toBe(false);
    const next = paymentLinkEmailNextAllowedAt(sentAt);
    expect(next?.getTime()).toBe(
      new Date('2026-12-01T10:30:00.000Z').getTime() +
        PAYMENT_LINK_EMAIL_COOLDOWN_MS,
    );
  });

  it('permite reenviar cuando ya pasó el cooldown', () => {
    const sentAt = new Date('2026-12-01T07:00:00.000Z').toISOString();
    expect(canSendPaymentLinkEmail(sentAt)).toBe(true);
  });
});