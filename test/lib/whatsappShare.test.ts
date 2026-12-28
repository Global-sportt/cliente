import {
  sampleData,
  mockNormalizeWhatsAppPhone,
  mockNormalizeWhatsAppPhone2,
  mockBuildPaymentLinkWhatsAppUrl,
} from './mocks/whatsappShare.mock';
import { describe, expect, it } from 'vitest';
import {
  buildPaymentLinkWhatsAppUrl,
  buildPaymentLinkWhatsAppUrlForPhone,
  normalizeWhatsAppPhone,
} from '../../src/lib/whatsappShare';

describe('normalizeWhatsAppPhone', () => {
  it('prefija 57 a móviles colombianos de 10 dígitos', () => {
    expect(normalizeWhatsAppPhone(mockNormalizeWhatsAppPhone)).toBe('573001234567');
  });

  it('rechaza números demasiado cortos', () => {
    expect(normalizeWhatsAppPhone(mockNormalizeWhatsAppPhone2)).toBeNull();
  });
});

describe('WhatsApp payment link URLs', () => {
  it('genera wa.me genérico con el mensaje completo', () => {
    const url = buildPaymentLinkWhatsAppUrl(mockBuildPaymentLinkWhatsAppUrl, sampleData.bK1Id);
    expect(url).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(new URL(url).searchParams.get('text')).toBe(
      'Hola, completa el pago de tu reserva (BK1) en este enlace: https://app/pagar/1',
    );
  });

  it('genera wa.me al número cuando el teléfono es válido', () => {
    const url = buildPaymentLinkWhatsAppUrlForPhone(
      sampleData.buildPaymentLinkWhatsAppUrlForPhoneInput,
      mockBuildPaymentLinkWhatsAppUrl,
      sampleData.bK1Id,
    );
    expect(url).toBe(
      `https://wa.me/573001234567?text=${encodeURIComponent(
        'Hola, completa el pago de tu reserva (BK1) en este enlace: https://app/pagar/1',
      )}`,
    );
  });

  it('devuelve null si el teléfono no normaliza', () => {
    expect(
      buildPaymentLinkWhatsAppUrlForPhone(sampleData.buildPaymentLinkWhatsAppUrlForPhoneInput2, mockBuildPaymentLinkWhatsAppUrl),
    ).toBeNull();
  });
});