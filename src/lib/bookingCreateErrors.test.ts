import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { bookingCreateErrorMessage } from './bookingCreateErrors';

describe('copy del alta de reservas', () => {
  it('explica cómo salir de un total cero con tarjeta', () => {
    const error = new ApiError(422, {
      status: 422,
      code: 'CARD_PAYMENT_TOTAL_REQUIRED',
      message: 'El total a cobrar con tarjeta debe ser mayor que cero.',
    });

    expect(bookingCreateErrorMessage(error)).toBe(
      'Con tarjeta el total debe ser mayor que cero: quita el código de descuento o cobra en efectivo o por transferencia.',
    );
  });

  it('conserva el mensaje del servidor para el resto de rechazos', () => {
    const error = new ApiError(409, {
      status: 409,
      code: 'SLOT_TAKEN',
      message: 'La franja ya está ocupada.',
    });

    expect(bookingCreateErrorMessage(error)).toBe('La franja ya está ocupada.');
  });

  it('no inventa un mensaje cuando el fallo no viene de la API', () => {
    expect(bookingCreateErrorMessage(new Error('sin jugador'))).toBe(
      'No pudimos completar la solicitud.',
    );
  });
});
