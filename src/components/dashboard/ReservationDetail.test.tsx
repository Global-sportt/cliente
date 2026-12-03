import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookingView } from '../../dashboard/bookingView';
import { ReservationDetail } from './ReservationDetail';

vi.mock('../../api/bookingWithPlayerContact', () => ({
  bookingPlayerContactKeys: {
    one: (est: string, id: string) => ['booking-player-contact', est, id] as const,
  },
  fetchBookingWithPlayerContact: vi.fn().mockResolvedValue({
    playerPhone: '3009998877',
    playerEmail: 'j@test.com',
  }),
}));

const reservation: BookingView = {
  id: 'res-1',
  publicCode: 'BK-RES',
  court: 'Cancha central',
  when: 'Mañana',
  schedule: '08:00 – 09:00',
  priceLabel: '$45.000',
  client: 'Cliente demo',
  administrator: null,
  status: 'pending_payment',
  statusLabel: 'Pendiente de pago',
  sport: 'futbol',
};

function renderDetail(props: ComponentProps<typeof ReservationDetail>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(ReservationDetail, props),
    ),
  );
}

describe('ReservationDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('no renderiza sin reserva seleccionada', () => {
    expect(
      renderDetail({
        reservation: null,
        onClose: () => undefined,
      }),
    ).toBe('');
  });

  it('muestra bloque de pago con tarjeta cuando aplica', () => {
    const html = renderDetail({
      reservation,
      onClose: () => undefined,
      paymentMethod: 'card',
      establishmentId: 'est-1',
      booking: { id: 'res-1', playerId: 'p1' },
    });
    expect(html).toContain('Enlace de pago');
    expect(html).toContain('dash-reservation-pay-section');
    expect(html).toContain('BK-RES');
  });
});