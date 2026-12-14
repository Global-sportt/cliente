/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookingView } from '../../dashboard/bookingView';
import { installTransport } from '../../api/testTransport';
import { ReservationDetail } from './ReservationDetail';

afterEach(cleanup);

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

const paymentProps: ComponentProps<typeof ReservationDetail> = {
  reservation,
  onClose: () => undefined,
  paymentMethod: 'card',
  establishmentId: 'est-1',
  booking: { id: 'res-1', playerId: 'p1' },
};

let transport: ReturnType<typeof installTransport>;

function renderDetail(props: ComponentProps<typeof ReservationDetail>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    createElement(
      QueryClientProvider,
      { client },
      createElement(ReservationDetail, props),
    ),
  );
}

describe('ReservationDetail', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_PAYMENT_FLOW_MOCK', '0');
    document.cookie = 'reservas_csrf=';
    transport = installTransport(() => ({
      status: 200,
      data: { id: 'res-1', playerPhone: '3009998877', playerEmail: 'j@test.com' },
    }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllEnvs();
  });

  it('no renderiza sin reserva seleccionada', () => {
    const { container } = renderDetail({
      reservation: null,
      onClose: () => undefined,
    });
    expect(container.innerHTML).toBe('');
  });

  it('monta el detalle y habilita WhatsApp con el teléfono del cliente HTTP', async () => {
    renderDetail(paymentProps);
    expect(screen.getByText(/Enlace de pago/)).toBeTruthy();
    expect(screen.getByText(/BK-RES/)).toBeTruthy();
    await screen.findByText('3009998877');
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toBeTruthy();
    expect(transport.requests.at(-1)!.url).toBe(
      '/establishments/est-1/bookings/res-1/with-player-contact',
    );
  });

  it('no ofrece confirmar a mano una reserva con tarjeta pendiente', () => {
    const onStatus = vi.fn();
    renderDetail({ ...paymentProps, onStatus });

    expect(screen.getByText('Pago con tarjeta pendiente')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmada' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancelada' })).toBeTruthy();
  });

  it('deja confirmar una transferencia pendiente y avisa del cobro', () => {
    renderDetail({ ...paymentProps, paymentMethod: 'transfer', onStatus: vi.fn() });

    expect(screen.getByText('Transferencia pendiente')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirmada' })).toBeTruthy();
    // La llave de transferencia no viaja en el detalle del panel.
    expect(screen.queryByText(/llave i?de transferencias/i)).toBeNull();
  });

  it('no pide pago cuando la reserva ya está confirmada', () => {
    renderDetail({
      ...paymentProps,
      reservation: { ...reservation, status: 'confirmed', statusLabel: 'Confirmada' },
    });

    expect(screen.queryByText('Pago con tarjeta pendiente')).toBeNull();
  });

  it('muestra reintento cuando la consulta de contacto falla', async () => {
    transport.setHandler(() => ({ error: 'network' }));
    renderDetail(paymentProps);
    expect(await screen.findByText(/No pudimos consultar el teléfono/)).toBeTruthy();

    transport.setHandler(() => ({
      status: 200,
      data: { id: 'res-1', playerPhone: '3001112233', playerEmail: 'j@test.com' },
    }));
    const before = transport.requests.length;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByText('3001112233');
    expect(transport.requests.length).toBeGreaterThan(before);
  });

  it('ofrece abrir la cuenta por cobrar desde el detalle', () => {
    const onOpen = vi.fn();
    renderDetail({
      reservation: { ...reservation, id: 'bk-9', status: 'confirmed', statusLabel: 'Confirmada' },
      onClose: () => undefined,
      creditAction: { onOpen },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Abrir cuenta por cobrar' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('explica por qué una reserva no se puede convertir en crédito', () => {
    renderDetail({
      reservation,
      onClose: () => undefined,
      creditAction: { disabled: true },
    });

    expect(
      screen.queryByRole('button', { name: 'Abrir cuenta por cobrar' }),
    ).toBeNull();
    expect(screen.getByText(/Solo una reserva confirmada/)).toBeTruthy();
  });

  it('un 401 fallido deja el estado de recuperación visible', async () => {
    transport.setHandler((config) => {
      if (config.url === '/auth/csrf') return { status: 200, data: {} };
      return {
        status: 401,
        data: { status: 401, code: 'UNAUTHENTICATED', message: 'no' },
      };
    });
    renderDetail(paymentProps);
    expect(await screen.findByText(/No pudimos consultar el teléfono/)).toBeTruthy();
    expect(transport.requests.some((request) => request.url === '/auth/refresh')).toBe(true);
  });
});
