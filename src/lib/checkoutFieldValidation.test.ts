import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  digitsOnly,
  formatCardExpiry,
  formatPhoneDisplay,
  isValidEmail,
  validateCardExpiry,
  validateNationalDocument,
} from './checkoutFieldValidation';

describe('checkoutFieldValidation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formatea dígitos, vencimiento y teléfono', () => {
    expect(digitsOnly('30a45', 4)).toBe('3045');
    expect(formatCardExpiry('1228')).toBe('12/28');
    expect(formatPhoneDisplay('3001234567')).toBe('300 123 4567');
  });

  it('valida correo y documentos con casos válidos e inválidos', () => {
    expect(isValidEmail('a@b.co')).toBe(true);
    expect(isValidEmail('a@@b.co')).toBe(false);
    expect(isValidEmail('sin-arroba')).toBe(false);
    expect(validateNationalDocument('CC', '12345')).toMatch(/cédula/i);
    expect(validateNationalDocument('CC', '123456')).toBeNull();
    expect(validateNationalDocument('NIT', '900123456')).toBeNull();
    expect(validateNationalDocument('NIT', '12345678')).toMatch(/NIT/i);
  });

  it('rechaza tarjeta vencida', () => {
    expect(validateCardExpiry('01/20')).toMatch(/vencida/i);
    expect(validateCardExpiry('12/30')).toBeNull();
  });
});