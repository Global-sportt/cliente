/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BookingView } from '../../dashboard/bookingView';
import { DEFAULT_PAYMENT_REMINDER_TEMPLATE } from '../../lib/paymentReminderMessage';
import { PaymentReminderConfirmModal } from './PaymentReminderConfirmModal';

afterEach(cleanup);

const reservation: BookingView = {
  id: 'bk-1',
  publicCode: 'R-1',
  court: 'Cancha Norte',
  when: '5 dic, 10:00',
  schedule: 'Viernes, 5 de diciembre, 10:00',
  priceLabel: '$ 45.000',
  client: 'Ana Pérez',
  administrator: null,
  status: 'pending_payment',
  statusLabel: 'Pendiente de pago',
  sport: 'padel',
};

function renderModal(overrides: Partial<Parameters<typeof PaymentReminderConfirmModal>[0]> = {}) {
  const onTemplateChange = vi.fn();
  const onConfirm = vi.fn();
  const onSaveDefault = vi.fn();
  const onClose = vi.fn();
  render(
    <PaymentReminderConfirmModal
      reservation={reservation}
      establishmentName="Sede Norte"
      messageTemplate="Hola, tu reserva {{codigo}} en {{cancha}} sigue pendiente."
      onTemplateChange={onTemplateChange}
      onClose={onClose}
      onSaveDefault={onSaveDefault}
      onConfirm={onConfirm}
      {...overrides}
    />,
  );
  return { onTemplateChange, onConfirm, onSaveDefault, onClose };
}

describe('PaymentReminderConfirmModal', () => {
  it('previsualiza el mensaje con los datos de la reserva y confirma el envío', () => {
    const calls = renderModal();

    expect(
      screen.getByText('Hola, tu reserva R-1 en Cancha Norte sigue pendiente.'),
    ).toBeTruthy();
    expect(screen.getByText('Ana Pérez · Cancha Norte · 5 dic, 10:00')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Enviar recordatorio push' }));

    expect(calls.onConfirm).toHaveBeenCalledTimes(1);
    expect(calls.onSaveDefault).not.toHaveBeenCalled();
  });

  it('valida que el mensaje no esté vacío antes de enviar o guardar', () => {
    const calls = renderModal({ messageTemplate: '   ' });

    fireEvent.click(screen.getByRole('button', { name: 'Enviar recordatorio push' }));
    expect(screen.getByRole('alert').textContent).toBe('Escribe el mensaje del recordatorio.');
    expect(calls.onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar como predeterminado' }));
    expect(calls.onSaveDefault).not.toHaveBeenCalled();
  });

  it('restaura la plantilla predeterminada y edita el texto', () => {
    const calls = renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'Restaurar predeterminado' }));
    expect(calls.onTemplateChange).toHaveBeenCalledWith(DEFAULT_PAYMENT_REMINDER_TEMPLATE);

    fireEvent.change(screen.getByLabelText('Plantilla (editable)'), {
      target: { value: 'Nuevo mensaje' },
    });
    expect(calls.onTemplateChange).toHaveBeenCalledWith('Nuevo mensaje');
  });

  it('deshabilita las acciones mientras envía', () => {
    renderModal({ pending: true });

    expect((screen.getByRole('button', { name: 'Enviando…' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(
      (screen.getByRole('button', { name: 'Cancelar' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Cerrar' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
