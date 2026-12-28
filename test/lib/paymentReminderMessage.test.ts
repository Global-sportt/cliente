import {
  sampleData,
  makePaymentReminderMessageInput,
  mockWriteMockPaymentReminderTemplate,
  mockWriteMockPaymentReminderTemplate2,
} from './mocks/paymentReminderMessage.mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PAYMENT_REMINDER_TEMPLATE,
  readMockPaymentReminderTemplate,
  renderPaymentReminderMessage,
  resolvedReminderTemplate,
  writeMockPaymentReminderTemplate,
} from '../../src/lib/paymentReminderMessage';

describe('paymentReminderMessage', () => {
  it('usa plantilla por defecto cuando no hay guardada', () => {
    expect(resolvedReminderTemplate(null)).toBe(DEFAULT_PAYMENT_REMINDER_TEMPLATE);
    expect(resolvedReminderTemplate(sampleData.spaces)).toBe(DEFAULT_PAYMENT_REMINDER_TEMPLATE);
  });

  it('reemplaza marcadores en el mensaje', () => {
    const text = renderPaymentReminderMessage(sampleData.codigoCodigoEnCancha, makePaymentReminderMessageInput());
    expect(text).toBe('Código BK-9 en Central');
  });

  describe('plantilla mock en localStorage', () => {
    const storage = new Map<string, string>();

    beforeEach(() => {
      storage.clear();
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
        removeItem: (key: string) => {
          storage.delete(key);
        },
      });
    });

    it('guarda y lee por establecimiento sin sobrescribir otras sedes', () => {
      writeMockPaymentReminderTemplate(mockWriteMockPaymentReminderTemplate, sampleData.holaCodigoDeEst1);
      writeMockPaymentReminderTemplate(mockWriteMockPaymentReminderTemplate2, sampleData.holaCodigoDeEst2);
      expect(readMockPaymentReminderTemplate(mockWriteMockPaymentReminderTemplate)).toBe('Hola {{codigo}} de est-1');
      expect(readMockPaymentReminderTemplate(mockWriteMockPaymentReminderTemplate2)).toBe('Hola {{codigo}} de est-2');

      writeMockPaymentReminderTemplate(mockWriteMockPaymentReminderTemplate, null);
      expect(readMockPaymentReminderTemplate(mockWriteMockPaymentReminderTemplate)).toBeNull();
      expect(readMockPaymentReminderTemplate(mockWriteMockPaymentReminderTemplate2)).toBe('Hola {{codigo}} de est-2');
    });
  });
});