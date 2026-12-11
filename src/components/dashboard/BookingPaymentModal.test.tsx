/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockCreateBooking, mockGetBooking, resetPaymentFlowMock } from '../../mocks/paymentFlowMock';
import type { Booking } from '../../api/venue';

const api = vi.hoisted(() => ({ resolveEstablishmentBooking: vi.fn() }));

vi.mock('../../api/resolveBooking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/resolveBooking')>();
  return { ...actual, resolveEstablishmentBooking: api.resolveEstablishmentBooking };
});

import { ToastProvider } from '../ToastProvider';
import { BookingPaymentModal } from './BookingPaymentModal';

afterEach(cleanup);

function makeBooking(): Booking {
  return mockCreateBooking({
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'player-1',
    paymentMethod: 'card',
    startsAt: '2026-12-05T15:00:00.000Z',
    endsAt: '2026-12-05T16:00:00.000Z',
  });
}

function renderModal(
  booking: Booking,
  props: {
    audience?: 'staff' | 'player';
    variant?: 'modal' | 'embedded';
    onClose?: () => void;
    onPaid?: (booking: Booking) => void;
  } = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <BookingPaymentModal
          establishmentId="est-1"
          booking={booking}
          timeZone="America/Bogota"
          audience={props.audience}
          variant={props.variant}
          onClose={props.onClose ?? vi.fn()}
          onPaid={props.onPaid}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

function fillCard() {
  fireEvent.change(screen.getByLabelText('Nombre del titular'), {
    target: { value: 'Ana Pérez' },
  });
  fireEvent.change(screen.getByLabelText('Número de tarjeta'), {
    target: { value: '4242424242424242' },
  });
  fireEvent.change(screen.getByLabelText('Vencimiento'), { target: { value: '12/30' } });
  fireEvent.change(screen.getByLabelText('CVC'), { target: { value: '123' } });
}

describe('BookingPaymentModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetPaymentFlowMock();
    api.resolveEstablishmentBooking.mockImplementation((_id: string, bookingId: string) =>
      Promise.resolve(mockGetBooking(bookingId)),
    );
  });

  it('calcula el total, cobra con tarjeta y confirma la reserva', async () => {
    const booking = makeBooking();
    const onPaid = vi.fn();

    renderModal(booking, { onPaid });

    expect(screen.getByRole('heading', { name: `Reserva ${booking.publicCode}` })).toBeTruthy();
    expect(screen.getByText('Medios en el checkout DaviPay')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    expect(await screen.findByText('Total a cobrar')).toBeTruthy();
    expect(screen.getByText('$ 49.050')).toBeTruthy();
    expect(screen.getByText('$ 45.000')).toBeTruthy();
    expect(screen.getByText('$ 2.250')).toBeTruthy();
    expect(screen.getByText('$ 1.800')).toBeTruthy();
    expect(screen.getByText('Modo de pruebas activo: usa los medios de prueba de DaviPay.')).toBeTruthy();

    fillCard();
    fireEvent.submit(document.querySelector('form.dash-payment-card-form')!);

    expect(await screen.findByText('Pago exitoso', {}, { timeout: 4000 })).toBeTruthy();
    expect(
      screen.getByText(`La reserva ${booking.publicCode} quedó confirmada.`),
    ).toBeTruthy();
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(onPaid.mock.calls[0][0]).toMatchObject({
      id: booking.id,
      status: 'confirmed',
    });
    expect(mockGetBooking(booking.id)?.status).toBe('confirmed');
  });

  it('valida los datos de la tarjeta antes de cobrar', async () => {
    const booking = makeBooking();
    renderModal(booking);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await screen.findByText('Datos de la tarjeta');

    fireEvent.submit(document.querySelector('form.dash-payment-card-form')!);

    expect(screen.getByText('Ingresa el nombre del titular de la tarjeta.')).toBeTruthy();
    expect(screen.getByText('Ingresa un número de tarjeta válido.')).toBeTruthy();
    expect(screen.getByText('Ingresa el CVC.')).toBeTruthy();
    expect(screen.queryByText('Pago exitoso')).toBeNull();
  });

  it('valida los datos de PSE al elegir ese medio', async () => {
    const booking = makeBooking();
    renderModal(booking);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await screen.findByRole('option', { name: /PSE/ });

    fireEvent.click(screen.getByRole('option', { name: /PSE/ }));
    expect(screen.getByText('Pago PSE')).toBeTruthy();

    fireEvent.submit(document.querySelector('form.dash-payment-pse-form')!);

    expect(screen.getByText('Selecciona un banco para PSE.')).toBeTruthy();
    expect(screen.getByText('Ingresa el correo electrónico.')).toBeTruthy();
  });

  it('cancela la reserva y cierra el modal', async () => {
    const booking = makeBooking();
    const onClose = vi.fn();
    renderModal(booking, { onClose });

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar reserva' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText(`Se canceló la reserva ${booking.publicCode}.`),
    ).toBeTruthy();
    expect(mockGetBooking(booking.id)).toBeUndefined();
  });

  it('en modo jugador incrustado no ofrece cancelar ni cerrar', () => {
    const booking = makeBooking();
    renderModal(booking, { audience: 'player', variant: 'embedded' });

    expect(screen.getByRole('region')).toBeTruthy();
    expect(screen.getByText(/Completa el pago con DaviPay para confirmar tu reserva/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancelar reserva' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
