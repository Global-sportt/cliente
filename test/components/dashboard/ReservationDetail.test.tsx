/** @vitest-environment jsdom */
import {
  sampleData,
  reservation,
  paymentProps,
  makeHttp200Id,
  makeConfirmedRenderDetail,
  makeNetworkError,
  makeHttp200Id2,
  makeConfirmedReservation,
  makeCreditAction,
  makeHttp200Response,
  makeUnauthenticatedError,
} from './mocks/ReservationDetail.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installTransport } from '../../api/mocks/testTransport.mock';
import { ReservationDetail } from '../../../src/components/dashboard/ReservationDetail';

afterEach(cleanup);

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
    transport = installTransport(() => (makeHttp200Id()));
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
    renderDetail({ ...paymentProps, paymentMethod: sampleData.paymentMethod, onStatus: vi.fn() });

    expect(screen.getByText('Transferencia pendiente')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirmada' })).toBeTruthy();
    // La llave de transferencia no viaja en el detalle del panel.
    expect(screen.queryByText(/llave i?de transferencias/i)).toBeNull();
  });

  it('no pide pago cuando la reserva ya está confirmada', () => {
    renderDetail(makeConfirmedRenderDetail());

    expect(screen.queryByText('Pago con tarjeta pendiente')).toBeNull();
  });

  it('muestra reintento cuando la consulta de contacto falla', async () => {
    transport.setHandler(() => (makeNetworkError()));
    renderDetail(paymentProps);
    expect(await screen.findByText(/No pudimos consultar el teléfono/)).toBeTruthy();

    transport.setHandler(() => (makeHttp200Id2()));
    const before = transport.requests.length;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByText('3001112233');
    expect(transport.requests.length).toBeGreaterThan(before);
  });

  it('ofrece abrir la cuenta por cobrar desde el detalle', () => {
    const onOpen = vi.fn();
    renderDetail({
      reservation: makeConfirmedReservation(),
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
      creditAction: makeCreditAction(),
    });

    expect(
      screen.queryByRole('button', { name: 'Abrir cuenta por cobrar' }),
    ).toBeNull();
    expect(screen.getByText(/Solo una reserva confirmada/)).toBeTruthy();
  });

  it('un 401 fallido deja el estado de recuperación visible', async () => {
    transport.setHandler((config) => {
      if (config.url === '/auth/csrf') return makeHttp200Response();
      return makeUnauthenticatedError();
    });
    renderDetail(paymentProps);
    expect(await screen.findByText(/No pudimos consultar el teléfono/)).toBeTruthy();
    expect(transport.requests.some((request) => request.url === '/auth/refresh')).toBe(true);
  });
});
