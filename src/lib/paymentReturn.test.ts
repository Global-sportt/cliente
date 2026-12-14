import { describe, expect, it } from 'vitest';
import {
  isBookingId,
  paymentReturnCopy,
  paymentReturnState,
  retryPaymentPath,
} from './paymentReturn';

const bookingId = '00000000-0000-4000-8000-000000000001';

describe('retorno de pago', () => {
  it('solo acepta ids con forma de UUID', () => {
    expect(isBookingId(bookingId)).toBe(true);
    expect(isBookingId(bookingId.toUpperCase())).toBe(true);
    expect(isBookingId('no-es-uuid')).toBe(false);
    expect(isBookingId('../../etc/passwd')).toBe(false);
    expect(isBookingId('https://evil.example/reservas/1')).toBe(false);
    expect(isBookingId(null)).toBe(false);
  });

  it('deriva el estado del pago desde la reserva de la API', () => {
    expect(paymentReturnState({ status: 'confirmed', paymentMethod: 'card' })).toBe('paid');
    expect(paymentReturnState({ status: 'checked_in', paymentMethod: 'card' })).toBe('paid');
    expect(paymentReturnState({ status: 'pending_payment', paymentMethod: 'card' })).toBe('pending');
    expect(paymentReturnState({ status: 'expired', paymentMethod: 'card' })).toBe('cancelled');
    expect(paymentReturnState({ status: 'cancelled', paymentMethod: 'card' })).toBe('cancelled');
    expect(paymentReturnState({ status: 'confirmed', paymentMethod: 'cash' })).toBe('unavailable');
    expect(paymentReturnState({ status: 'no_show', paymentMethod: 'card' })).toBe('unavailable');
  });

  it('no declara un cobro fallido solo porque la reserva venció o se canceló', () => {
    // Cerrar el checkout, que la sede cancele o que la reserva venza no prueba
    // que el cargo fallara: la copy informa y remite a la sede, nunca afirma un
    // pago fallido.
    const copy = paymentReturnCopy(paymentReturnState({ status: 'cancelled', paymentMethod: 'card' }));

    expect(copy.tone).toBe('warning');
    expect(copy.title).toBe('La reserva ya no está activa');
    expect(copy.message).not.toMatch(/no se completó|no se confirmó|fall/i);
    expect(copy.message).toMatch(/cargo/);
    expect(paymentReturnState({ status: 'expired', paymentMethod: 'card' })).toBe('cancelled');
  });

  it('escribe un mensaje por estado sin prometer cobros simulados', () => {
    expect(paymentReturnCopy('paid')).toMatchObject({ title: 'Pago confirmado', tone: 'success' });
    expect(paymentReturnCopy('pending').tone).toBe('info');
    expect(paymentReturnCopy('pending').message).toMatch(/se actualiza solo/);
    expect(paymentReturnCopy('unavailable').title).toBe('Estado de tu reserva');
  });

  it('arma el enlace de reintento solo con un id válido', () => {
    expect(retryPaymentPath(bookingId)).toBe(`/pagar/reserva/${bookingId}`);
    expect(retryPaymentPath('otra-cosa')).toBeNull();
    expect(retryPaymentPath(undefined)).toBeNull();
  });
});
