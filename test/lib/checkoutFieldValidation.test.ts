import { sampleData, mockDate, mockEmail } from './mocks/checkoutFieldValidation.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  digitsOnly,
  formatCardExpiry,
  formatPhoneDisplay,
  isValidEmail,
  validateCardExpiry,
  validateNationalDocument,
} from '../../src/lib/checkoutFieldValidation';

describe('checkoutFieldValidation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(mockDate));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formatea dígitos, vencimiento y teléfono', () => {
    expect(digitsOnly(sampleData.digitsOnlyInput, sampleData.digitsOnlyValue)).toBe('3045');
    expect(formatCardExpiry(sampleData.formatCardExpiryInput)).toBe('12/28');
    expect(formatPhoneDisplay(sampleData.formatPhoneDisplayInput)).toBe('300 123 4567');
  });

  it('valida correo y documentos con casos válidos e inválidos', () => {
    expect(isValidEmail(mockEmail)).toBe(true);
    expect(isValidEmail(sampleData.aBCo)).toBe(false);
    expect(isValidEmail(sampleData.sinArroba)).toBe(false);
    expect(validateNationalDocument(sampleData.cc, sampleData.validateNationalDocumentInput)).toMatch(/cédula/i);
    expect(validateNationalDocument(sampleData.cc, sampleData.validateNationalDocumentInput2)).toBeNull();
    expect(validateNationalDocument(sampleData.currencyNIT, sampleData.validateNationalDocumentInput3)).toBeNull();
    expect(validateNationalDocument(sampleData.currencyNIT, sampleData.validateNationalDocumentInput4)).toMatch(/NIT/i);
  });

  it('rechaza tarjeta vencida', () => {
    expect(validateCardExpiry(sampleData.validateCardExpiryInput)).toMatch(/vencida/i);
    expect(validateCardExpiry(sampleData.validateCardExpiryInput2)).toBeNull();
  });
});