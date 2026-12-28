/** @vitest-environment jsdom */
import {
  raw,
  view,
  makeMap,
  makeSet,
  mockBookingId,
  makePanelInput,
  makeCedulaDelJugadorInput,
} from './mocks/PendingPaymentPanel.mock';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PendingPaymentPanel } from '../../../src/components/dashboard/PendingPaymentPanel';

afterEach(cleanup);

function renderPanel(overrides: Partial<Parameters<typeof PendingPaymentPanel>[0]> = {}) {
  const onRequestSendReminder = vi.fn();
  const onRequestSendPaymentLinkEmail = vi.fn();
  const onCedulaChange = vi.fn();
  render(
    <PendingPaymentPanel
      cedula=""
      onCedulaChange={onCedulaChange}
      results={[view]}
      onRequestSendReminder={onRequestSendReminder}
      onRequestSendPaymentLinkEmail={onRequestSendPaymentLinkEmail}
      rawById={new Map(makeMap())}
      timeZone="America/Bogota"
      {...overrides}
    />,
  );
  return { onRequestSendReminder, onRequestSendPaymentLinkEmail, onCedulaChange };
}

describe('PendingPaymentPanel', () => {
  it('lista las reservas por cobrar con su cédula y envía recordatorio', () => {
    const calls = renderPanel();

    expect(screen.getByText('R-1')).toBeTruthy();
    expect(screen.getByText('Ana Pérez')).toBeTruthy();
    expect(screen.getByText(/Mostrando 1 reserva por cobrar/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Recordatorio push' }));

    expect(calls.onRequestSendReminder).toHaveBeenCalledWith(raw, view);
  });

  it('envía el enlace por correo y muestra el estado de envío', () => {
    const calls = renderPanel({ sendingEmailBookingIds: new Set(makeSet()) });

    const emailButton = screen.getByRole('button', { name: 'Enviando…' });
    expect((emailButton as HTMLButtonElement).disabled).toBe(true);
    expect(calls.onRequestSendPaymentLinkEmail).not.toHaveBeenCalled();
  });

  it('respeta el cooldown del recordatorio y del correo', () => {
    const recent = new Date().toISOString();
    renderPanel({
      rawById: new Map([
        [
          mockBookingId,
          { ...raw, lastPaymentReminderAt: recent, lastPaymentLinkEmailAt: recent },
        ],
      ]),
    });

    expect(screen.getByText(/Podrás reenviar push a las/)).toBeTruthy();
    expect(screen.getByText(/Podrás reenviar correo a las/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Recordatorio push' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Enlace por correo' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('filtra la cédula a dígitos y avisa cuando no hay pendientes', () => {
    const calls = renderPanel(makePanelInput());

    fireEvent.change(screen.getByLabelText('Cédula del jugador'), makeCedulaDelJugadorInput());

    expect(calls.onCedulaChange).toHaveBeenCalledWith('10001');
    expect(
      screen.getByText('No hay reservas pendientes de pago para esa cédula.'),
    ).toBeTruthy();
  });
});
