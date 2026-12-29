import { makeBookingNotCreditableError, makeBookingNotCreditableError2 } from './mocks/creditErrors.mock';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/client';
import { creditErrorMessage } from '../../src/credits/creditErrors';

describe('copy de créditos', () => {
  it('explica que una reserva cobrada con tarjeta no deja saldo que acreditar', () => {
    const error = new ApiError(409, makeBookingNotCreditableError());

    expect(creditErrorMessage(error)).toBe(
      'Esta reserva ya se cobró con tarjeta: no queda saldo por cobrar, así que no hace falta abrir un crédito.',
    );
  });

  it('conserva el mensaje del servidor para el resto de reservas no acreditables', () => {
    const error = new ApiError(409, makeBookingNotCreditableError2());

    expect(creditErrorMessage(error)).toBe('La reserva no tiene un valor cobrable.');
  });

  it('mantiene los mensajes locales y el genérico', () => {
    expect(creditErrorMessage(new Error('Ingresa un monto mayor a cero.'))).toBe(
      'Ingresa un monto mayor a cero.',
    );
    expect(creditErrorMessage(null)).toBe('No pudimos completar la solicitud.');
  });
});
