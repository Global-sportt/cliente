import { describe, expect, it } from 'vitest';
import {
  nextStatusesRequiringPayment,
  paymentRequirement,
  showsTransferKey,
} from './paymentRequirement';

describe('pago requerido por reserva', () => {
  it('distingue tarjeta, transferencia, efectivo y reservas ya resueltas', () => {
    expect(paymentRequirement({ status: 'pending_payment', paymentMethod: 'card' })).toBe(
      'card',
    );
    expect(
      paymentRequirement({ status: 'pending_payment', paymentMethod: 'transfer' }),
    ).toBe('transfer');
    expect(paymentRequirement({ status: 'pending_payment', paymentMethod: 'cash' })).toBe(
      'cash',
    );
    expect(paymentRequirement({ status: 'confirmed', paymentMethod: 'card' })).toBe(
      'none',
    );
    expect(paymentRequirement({ status: 'pending_payment' })).toBe('none');
  });

  it('no deja confirmar a mano una reserva con tarjeta pendiente', () => {
    const next = ['confirmed', 'cancelled', 'expired'] as const;
    expect(
      nextStatusesRequiringPayment(
        { status: 'pending_payment', paymentMethod: 'card' },
        next,
      ),
    ).toEqual(['cancelled', 'expired']);
    // Efectivo y transferencia los confirma el personal al recibir el dinero.
    expect(
      nextStatusesRequiringPayment(
        { status: 'pending_payment', paymentMethod: 'cash' },
        next,
      ),
    ).toEqual(['confirmed', 'cancelled', 'expired']);
    expect(
      nextStatusesRequiringPayment(
        { status: 'pending_payment', paymentMethod: 'transfer' },
        next,
      ),
    ).toEqual(['confirmed', 'cancelled', 'expired']);
  });

  it('la llave solo aplica a una transferencia pendiente', () => {
    expect(
      showsTransferKey({ status: 'pending_payment', paymentMethod: 'transfer' }),
    ).toBe(true);
    expect(showsTransferKey({ status: 'pending_payment', paymentMethod: 'card' })).toBe(
      false,
    );
    expect(
      showsTransferKey({ status: 'confirmed', paymentMethod: 'transfer' }),
    ).toBe(false);
  });
});
