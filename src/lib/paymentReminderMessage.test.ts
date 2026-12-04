import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PAYMENT_REMINDER_TEMPLATE,
  readMockPaymentReminderTemplate,
  renderPaymentReminderMessage,
  resolvedReminderTemplate,
  writeMockPaymentReminderTemplate,
} from './paymentReminderMessage';

describe('paymentReminderMessage', () => {
  it('usa plantilla por defecto cuando no hay guardada', () => {
    expect(resolvedReminderTemplate(null)).toBe(DEFAULT_PAYMENT_REMINDER_TEMPLATE);
    expect(resolvedReminderTemplate('   ')).toBe(DEFAULT_PAYMENT_REMINDER_TEMPLATE);
  });

  it('reemplaza marcadores en el mensaje', () => {
    const text = renderPaymentReminderMessage('Código {{codigo}} en {{cancha}}', {
      codigo: 'BK-9',
      cancha: 'Central',
      sede: 'Norte',
      fecha: 'lunes',
      monto: '$1',
    });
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
      writeMockPaymentReminderTemplate('est-1', 'Hola {{codigo}} de est-1');
      writeMockPaymentReminderTemplate('est-2', 'Hola {{codigo}} de est-2');
      expect(readMockPaymentReminderTemplate('est-1')).toBe('Hola {{codigo}} de est-1');
      expect(readMockPaymentReminderTemplate('est-2')).toBe('Hola {{codigo}} de est-2');

      writeMockPaymentReminderTemplate('est-1', null);
      expect(readMockPaymentReminderTemplate('est-1')).toBeNull();
      expect(readMockPaymentReminderTemplate('est-2')).toBe('Hola {{codigo}} de est-2');
    });
  });
});