import { sampleData, makeDefineProperty } from './mocks/bookingPaymentLink.mock';
import { describe, expect, it } from 'vitest';
import {
  absoluteBookingPaymentUrl,
  bookingPaymentPath,
} from '../../src/lib/bookingPaymentLink';

describe('bookingPaymentLink', () => {
  it('codifica el id en la ruta pública', () => {
    expect(bookingPaymentPath(sampleData.idConSlash)).toBe(
      '/pagar/reserva/id%2Fcon%2Fslash',
    );
  });

  it('usa origin en el navegador', () => {
    const original = globalThis.window;
    Object.defineProperty(globalThis, 'window', makeDefineProperty());
    expect(absoluteBookingPaymentUrl(sampleData.abc)).toBe(
      'https://panel.example/pagar/reserva/abc',
    );
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: original,
    });
  });
});