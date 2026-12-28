import { makeBookings, mockEmail } from './mocks/CreatedBookingPaymentLinksDialog.mock';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CreatedBookingPaymentLinksDialog } from '../../../src/components/dashboard/CreatedBookingPaymentLinksDialog';

describe('CreatedBookingPaymentLinksDialog', () => {
  it('no renderiza nada sin reservas', () => {
    const markup = renderToStaticMarkup(
      createElement(CreatedBookingPaymentLinksDialog, {
        bookings: [],
        onClose: () => undefined,
      }),
    );
    expect(markup).toBe('');
  });

  it('lista enlaces y muestra correo del jugador', () => {
    const html = renderToStaticMarkup(
      createElement(CreatedBookingPaymentLinksDialog, {
        bookings: makeBookings(),
        playerEmail: mockEmail,
        serverSendsEmail: true,
        onClose: () => undefined,
      }),
    );
    expect(html).toContain('Enlaces de pago');
    expect(html).toContain('jugador@test.com');
    expect(html).toContain('BK-1');
    expect(html).toContain('/pagar/reserva/b1');
  });
});