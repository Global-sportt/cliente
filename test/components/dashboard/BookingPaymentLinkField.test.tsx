/** @vitest-environment jsdom */
import { makeElementInput, mockBookingId } from './mocks/BookingPaymentLinkField.mock';
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookingPaymentLinkField } from '../../../src/components/dashboard/BookingPaymentLinkField';

afterEach(cleanup);

describe('BookingPaymentLinkField', () => {
  it('muestra enlace WhatsApp activo cuando hay teléfono', () => {
    render(
      createElement(BookingPaymentLinkField, makeElementInput()),
    );
    const link = screen.getByRole('link', { name: 'WhatsApp' });
    expect(link.getAttribute('href')).toContain('https://wa.me/573001234567');
    expect(link.getAttribute('href')).toContain(
      encodeURIComponent('/pagar/reserva/booking-uuid'),
    );
    expect(screen.getByText('3001234567')).toBeTruthy();
  });

  it('deshabilita WhatsApp sin teléfono y no ejecuta acciones', () => {
    const onSend = vi.fn();
    render(
      createElement(BookingPaymentLinkField, {
        bookingId: mockBookingId,
        compact: true,
        emailAction: {
          onSend,
          disabled: true,
          disabledHint: 'Espera un poco',
        },
      }),
    );
    const whatsapp = screen.getByRole('button', { name: 'WhatsApp' }) as HTMLButtonElement;
    expect(whatsapp.disabled).toBe(true);
    fireEvent.click(whatsapp);
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByText('Espera un poco')).toBeTruthy();
  });

  it('ejecuta el envío de correo cuando está habilitado', () => {
    const onSend = vi.fn();
    render(
      createElement(BookingPaymentLinkField, {
        bookingId: mockBookingId,
        emailAction: { onSend },
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: /Enviar enlace por correo/ }));
    expect(onSend).toHaveBeenCalledTimes(1);
  });
});
