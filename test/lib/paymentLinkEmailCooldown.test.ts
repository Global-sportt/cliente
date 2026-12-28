import { mockDate, mockDate2, mockDate3, mockDate4, mockDate5 } from './mocks/paymentLinkEmailCooldown.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canSendPaymentLinkEmail,
  paymentLinkEmailNextAllowedAt,
} from '../../src/lib/paymentLinkEmailCooldown';

describe('paymentLinkEmailCooldown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(mockDate));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('permite enviar si nunca se envió', () => {
    expect(canSendPaymentLinkEmail(null)).toBe(true);
    expect(paymentLinkEmailNextAllowedAt(null)).toBeNull();
  });

  it('bloquea dentro del cooldown y fija el próximo envío a las 14:30', () => {
    const sentAt = new Date(mockDate2).toISOString();
    expect(canSendPaymentLinkEmail(sentAt)).toBe(false);
    const next = paymentLinkEmailNextAllowedAt(sentAt);
    expect(next?.toISOString()).toBe('2026-12-01T14:30:00.000Z');
  });

  it('se desbloquea exactamente al cumplirse las cuatro horas', () => {
    const sentAt = new Date(mockDate2).toISOString();
    expect(
      canSendPaymentLinkEmail(sentAt, new Date(mockDate3).getTime()),
    ).toBe(false);
    expect(
      canSendPaymentLinkEmail(sentAt, new Date(mockDate4).getTime()),
    ).toBe(true);
  });

  it('permite reenviar cuando ya pasó el cooldown', () => {
    const sentAt = new Date(mockDate5).toISOString();
    expect(canSendPaymentLinkEmail(sentAt)).toBe(true);
  });
});