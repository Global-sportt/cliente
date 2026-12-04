import { describe, expect, it } from 'vitest';
import {
  buildPaymentLinkWhatsAppUrl,
  buildPaymentLinkWhatsAppUrlForPhone,
  normalizeWhatsAppPhone,
} from './whatsappShare';

describe('normalizeWhatsAppPhone', () => {
  it('prefija 57 a móviles colombianos de 10 dígitos', () => {
    expect(normalizeWhatsAppPhone('300 123 4567')).toBe('573001234567');
  });

  it('rechaza números demasiado cortos', () => {
    expect(normalizeWhatsAppPhone('12345')).toBeNull();
  });
});

describe('WhatsApp payment link URLs', () => {
  it('genera wa.me genérico con el mensaje completo', () => {
    const url = buildPaymentLinkWhatsAppUrl('https://app/pagar/1', 'BK1');
    expect(url).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(new URL(url).searchParams.get('text')).toBe(
      'Hola, completa el pago de tu reserva (BK1) en este enlace: https://app/pagar/1',
    );
  });

  it('genera wa.me al número cuando el teléfono es válido', () => {
    const url = buildPaymentLinkWhatsAppUrlForPhone(
      '3001234567',
      'https://app/pagar/1',
      'BK1',
    );
    expect(url).toBe(
      `https://wa.me/573001234567?text=${encodeURIComponent(
        'Hola, completa el pago de tu reserva (BK1) en este enlace: https://app/pagar/1',
      )}`,
    );
  });

  it('devuelve null si el teléfono no normaliza', () => {
    expect(
      buildPaymentLinkWhatsAppUrlForPhone('12', 'https://app/pagar/1'),
    ).toBeNull();
  });
});