/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ChatBookingContext } from '../../api/chat';
import { ChatContextCard } from './ChatContextCard';

const TIME_ZONE = 'America/Bogota';

const CONTEXT: ChatBookingContext = {
  bookingId: 'bk-1',
  publicCode: 'R-77',
  space: { id: 'sp-1', name: 'Cancha Norte' },
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'confirmed',
  paymentMethod: 'transfer',
  paymentStatus: 'paid',
  totalMinor: '9000000',
  currency: 'COP',
};

afterEach(cleanup);

describe('ChatContextCard', () => {
  it('explica que el contexto aparece con la primera reserva', () => {
    render(<ChatContextCard context={null} timeZone={TIME_ZONE} />);

    expect(screen.getByText(/Todavía no hay reservas/)).toBeTruthy();
    expect(screen.queryByLabelText('Contexto de la reserva')).toBeNull();
  });

  it('pinta la reserva: cancha, fecha, horario, estado y pago', () => {
    render(<ChatContextCard context={CONTEXT} timeZone={TIME_ZONE} />);

    const section = screen.getByLabelText('Contexto de la reserva');
    expect(section.textContent).toContain('Reserva R-77');
    expect(screen.getByText('Cancha Norte')).toBeTruthy();
    // El estado aparece en el chip y en la ficha del contexto.
    expect(screen.getAllByText('Confirmada')).toHaveLength(2);
    expect(screen.getByText(/Transferencia.*Pagado/)).toBeTruthy();
    expect(screen.getByText(/·\s*\$/)).toBeTruthy();
    // Fecha en la zona de la sede, con mayúscula inicial.
    expect(screen.getByText(/^[A-ZÁÉÍÓÚ].*diciembre/)).toBeTruthy();
  });

  it('tolera cancha sin nombre, estado desconocido y monto vacío', () => {
    render(
      <ChatContextCard
        context={{
          ...CONTEXT,
          space: { id: 'sp-2', name: '' },
          status: 'mystery' as ChatBookingContext['status'],
          paymentStatus: null,
          totalMinor: '',
        }}
        timeZone={TIME_ZONE}
      />,
    );

    // La etiqueta y el respaldo comparten texto cuando la cancha no tiene nombre.
    expect(screen.getAllByText('Cancha')).toHaveLength(2);
    // Sin estado conocido se muestra el valor crudo de la API.
    expect(screen.getAllByText('mystery')).toHaveLength(2);
    // Sin método de pago cobrado ni total no se añade el importe.
    expect(screen.queryByText(/·\s*\$/)).toBeNull();
  });
});
