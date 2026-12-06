/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../../api/venue';
import type { BookingView } from '../../dashboard/bookingView';
import { PendingPaymentPanel } from './PendingPaymentPanel';

afterEach(cleanup);

const raw: Booking = {
  id: 'bk-1',
  publicCode: 'R-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: '1000123456',
  createdByUserId: 'user-1',
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'pending_payment',
  paymentMethod: 'card',
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
};

const view: BookingView = {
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
      rawById={new Map([['bk-1', raw]])}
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
    const calls = renderPanel({ sendingEmailBookingIds: new Set(['bk-1']) });

    const emailButton = screen.getByRole('button', { name: 'Enviando…' });
    expect((emailButton as HTMLButtonElement).disabled).toBe(true);
    expect(calls.onRequestSendPaymentLinkEmail).not.toHaveBeenCalled();
  });

  it('respeta el cooldown del recordatorio y del correo', () => {
    const recent = new Date().toISOString();
    renderPanel({
      rawById: new Map([
        [
          'bk-1',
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
    const calls = renderPanel({ results: [], cedula: '10001' });

    fireEvent.change(screen.getByLabelText('Cédula del jugador'), {
      target: { value: '10a0b0c1' },
    });

    expect(calls.onCedulaChange).toHaveBeenCalledWith('10001');
    expect(
      screen.getByText('No hay reservas pendientes de pago para esa cédula.'),
    ).toBeTruthy();
  });
});
