import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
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

  it('bloquea dentro del cooldown y fija el próximo envío a las 14:30', () => {
    const sentAt = new Date('2026-12-01T10:30:00.000Z').toISOString();
    expect(canSendPaymentLinkEmail(sentAt)).toBe(false);
    const next = paymentLinkEmailNextAllowedAt(sentAt);
    expect(next?.toISOString()).toBe('2026-12-01T14:30:00.000Z');
  });

  it('se desbloquea exactamente al cumplirse las cuatro horas', () => {
    const sentAt = new Date('2026-12-01T10:30:00.000Z').toISOString();
    expect(
      canSendPaymentLinkEmail(sentAt, new Date('2026-12-01T14:29:59.999Z').getTime()),
    ).toBe(false);
    expect(
      canSendPaymentLinkEmail(sentAt, new Date('2026-12-01T14:30:00.000Z').getTime()),
    ).toBe(true);
  });

  it('permite reenviar cuando ya pasó el cooldown', () => {
    const sentAt = new Date('2026-12-01T07:00:00.000Z').toISOString();
    expect(canSendPaymentLinkEmail(sentAt)).toBe(true);
  });
});