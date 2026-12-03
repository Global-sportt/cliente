import { describe, expect, it } from 'vitest';
import {
  absoluteBookingPaymentUrl,
  bookingPaymentPath,
} from './bookingPaymentLink';

describe('bookingPaymentLink', () => {
  it('codifica el id en la ruta pública', () => {
    expect(bookingPaymentPath('id/con/slash')).toBe(
      '/pagar/reserva/id%2Fcon%2Fslash',
    );
  });

  it('usa origin en el navegador', () => {
    const original = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { location: { origin: 'https://panel.example' } },
    });
    expect(absoluteBookingPaymentUrl('abc')).toBe(
      'https://panel.example/pagar/reserva/abc',
    );
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: original,
    });
  });
});