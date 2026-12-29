import {
  makePendingPaymentPaymentRequirement,
  makePendingPaymentPaymentRequirement2,
  makePendingPaymentPaymentRequirement3,
  makeConfirmedPaymentRequirement,
  makePendingPaymentPaymentRequirement4,
  makeConfirmedShowsTransferKey,
} from './mocks/paymentRequirement.mock';
import { describe, expect, it } from 'vitest';
import {
  nextStatusesRequiringPayment,
  paymentRequirement,
  showsTransferKey,
} from '../../src/lib/paymentRequirement';

describe('pago requerido por reserva', () => {
  it('distingue tarjeta, transferencia, efectivo y reservas ya resueltas', () => {
    expect(paymentRequirement(makePendingPaymentPaymentRequirement())).toBe(
      'card',
    );
    expect(
      paymentRequirement(makePendingPaymentPaymentRequirement2()),
    ).toBe('transfer');
    expect(paymentRequirement(makePendingPaymentPaymentRequirement3())).toBe(
      'cash',
    );
    expect(paymentRequirement(makeConfirmedPaymentRequirement())).toBe(
      'none',
    );
    expect(paymentRequirement(makePendingPaymentPaymentRequirement4())).toBe('none');
  });

  it('no deja confirmar a mano una reserva con tarjeta pendiente', () => {
    const next = ['confirmed', 'cancelled', 'expired'] as const;
    expect(
      nextStatusesRequiringPayment(
        makePendingPaymentPaymentRequirement(),
        next,
      ),
    ).toEqual(['cancelled', 'expired']);
    // Efectivo y transferencia los confirma el personal al recibir el dinero.
    expect(
      nextStatusesRequiringPayment(
        makePendingPaymentPaymentRequirement3(),
        next,
      ),
    ).toEqual(['confirmed', 'cancelled', 'expired']);
    expect(
      nextStatusesRequiringPayment(
        makePendingPaymentPaymentRequirement2(),
        next,
      ),
    ).toEqual(['confirmed', 'cancelled', 'expired']);
  });

  it('la llave solo aplica a una transferencia pendiente', () => {
    expect(
      showsTransferKey(makePendingPaymentPaymentRequirement2()),
    ).toBe(true);
    expect(showsTransferKey(makePendingPaymentPaymentRequirement())).toBe(
      false,
    );
    expect(
      showsTransferKey(makeConfirmedShowsTransferKey()),
    ).toBe(false);
  });
});
