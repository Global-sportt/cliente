import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BookingPaymentLinkField } from './BookingPaymentLinkField';

describe('BookingPaymentLinkField', () => {
  it('muestra enlace WhatsApp activo cuando hay teléfono', () => {
    const html = renderToStaticMarkup(
      createElement(BookingPaymentLinkField, {
        bookingId: 'booking-uuid',
        publicCode: 'BK-DEMO',
        playerPhone: '3001234567',
      }),
    );
    expect(html).toContain('dash-pay-tool--wa');
    expect(html).toContain('href="https://wa.me/573001234567');
    expect(html).toContain('/pagar/reserva/booking-uuid');
    expect(html).toContain('3001234567');
  });

  it('deshabilita WhatsApp sin teléfono y ofrece reenvío por correo', () => {
    const html = renderToStaticMarkup(
      createElement(BookingPaymentLinkField, {
        bookingId: 'booking-uuid',
        compact: true,
        emailAction: {
          onSend: () => undefined,
          disabled: true,
          disabledHint: 'Espera un poco',
        },
      }),
    );
    expect(html).toContain('is-muted');
    expect(html).toContain('Enviar enlace por correo');
    expect(html).toContain('Espera un poco');
    expect(html).toContain('is-compact');
  });
});