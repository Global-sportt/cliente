import {
  sampleData,
  bookingId,
  mockIsBookingId,
  makeConfirmedPaymentReturnState,
  makeCheckedInPaymentReturnState,
  makePendingPaymentPaymentReturnState,
  makeExpiredPaymentReturnState,
  makeCancelledPaymentReturnState,
  makeConfirmedPaymentReturnState2,
  makeNoShowPaymentReturnState,
} from './mocks/paymentReturn.mock';
import { describe, expect, it } from 'vitest';
import {
  isBookingId,
  paymentReturnCopy,
  paymentReturnState,
  retryPaymentPath,
} from '../../src/lib/paymentReturn';

describe('retorno de pago', () => {
  it('solo acepta ids con forma de UUID', () => {
    expect(isBookingId(bookingId)).toBe(true);
    expect(isBookingId(bookingId.toUpperCase())).toBe(true);
    expect(isBookingId(sampleData.noEsUuid)).toBe(false);
    expect(isBookingId(sampleData.isBookingIdInput)).toBe(false);
    expect(isBookingId(mockIsBookingId)).toBe(false);
    expect(isBookingId(null)).toBe(false);
  });

  it('deriva el estado del pago desde la reserva de la API', () => {
    expect(paymentReturnState(makeConfirmedPaymentReturnState())).toBe('paid');
    expect(paymentReturnState(makeCheckedInPaymentReturnState())).toBe('paid');
    expect(paymentReturnState(makePendingPaymentPaymentReturnState())).toBe('pending');
    expect(paymentReturnState(makeExpiredPaymentReturnState())).toBe('cancelled');
    expect(paymentReturnState(makeCancelledPaymentReturnState())).toBe('cancelled');
    expect(paymentReturnState(makeConfirmedPaymentReturnState2())).toBe('unavailable');
    expect(paymentReturnState(makeNoShowPaymentReturnState())).toBe('unavailable');
  });

  it('no declara un cobro fallido solo porque la reserva venció o se canceló', () => {
    // Cerrar el checkout, que la sede cancele o que la reserva venza no prueba
    // que el cargo fallara: la copy informa y remite a la sede, nunca afirma un
    // pago fallido.
    const copy = paymentReturnCopy(paymentReturnState(makeCancelledPaymentReturnState()));

    expect(copy.tone).toBe('warning');
    expect(copy.title).toBe('La reserva ya no está activa');
    expect(copy.message).not.toMatch(/no se completó|no se confirmó|fall/i);
    expect(copy.message).toMatch(/cargo/);
    expect(paymentReturnState(makeExpiredPaymentReturnState())).toBe('cancelled');
  });

  it('escribe un mensaje por estado sin prometer cobros simulados', () => {
    expect(paymentReturnCopy(sampleData.paid)).toMatchObject({ title: 'Pago confirmado', tone: 'success' });
    expect(paymentReturnCopy(sampleData.pending).tone).toBe('info');
    expect(paymentReturnCopy(sampleData.pending).message).toMatch(/se actualiza solo/);
    expect(paymentReturnCopy(sampleData.unavailable).title).toBe('Estado de tu reserva');
  });

  it('arma el enlace de reintento solo con un id válido', () => {
    expect(retryPaymentPath(bookingId)).toBe(`/pagar/reserva/${bookingId}`);
    expect(retryPaymentPath(sampleData.otraCosa)).toBeNull();
    expect(retryPaymentPath(undefined)).toBeNull();
  });
});
