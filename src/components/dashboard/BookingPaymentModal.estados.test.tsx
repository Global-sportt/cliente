/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  mockCreateBooking,
  mockGetBooking,
  resetPaymentFlowMock,
} from '../../mocks/paymentFlowMock';
import type { CardPaymentStartResponse } from '../../api/cardPayments';
import type { Booking } from '../../api/venue';

const api = vi.hoisted(() => ({
  resolveEstablishmentBooking: vi.fn(),
  resolvePublicBookingForPayment: vi.fn(),
  startTenantCardPayment: vi.fn(),
  startMyCardPayment: vi.fn(),
  openDavipayCheckout: vi.fn(),
}));

vi.mock('../../api/resolveBooking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/resolveBooking')>();
  return {
    ...actual,
    resolveEstablishmentBooking: api.resolveEstablishmentBooking,
    resolvePublicBookingForPayment: api.resolvePublicBookingForPayment,
  };
});

vi.mock('../../api/cardPayments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/cardPayments')>();
  return {
    ...actual,
    startTenantCardPayment: api.startTenantCardPayment,
    startMyCardPayment: api.startMyCardPayment,
  };
});

vi.mock('../../lib/davipayCheckout', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/davipayCheckout')>();
  return { ...actual, openDavipayCheckout: api.openDavipayCheckout };
});

import { ToastProvider } from '../ToastProvider';
import { BookingPaymentModal } from './BookingPaymentModal';

afterEach(cleanup);

const session: CardPaymentStartResponse = {
  paymentId: 'pay-1',
  reference: 'REF-1',
  status: 'pending',
  currency: 'COP',
  bookingAmountMinor: '4500000',
  platformFeeMinor: '225000',
  gatewayFeeEstimatedMinor: '180000',
  totalMinor: '4905000',
  internationalCardsAllowed: true,
  checkout: {
    sessionId: 'sess-1',
    checkoutScriptUrl: 'https://checkout.epayco.co/checkout.js',
    testMode: false,
  },
};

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

function renderModal(
  booking: Booking,
  props: {
    audience?: 'staff' | 'player';
    variant?: 'modal' | 'embedded';
    queueLabel?: string;
    onClose?: () => void;
    onContinue?: () => void;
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
          queueLabel={props.queueLabel}
          audience={props.audience}
          variant={props.variant}
          onClose={props.onClose ?? vi.fn()}
          onContinue={props.onContinue}
          onPaid={props.onPaid}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  resetPaymentFlowMock();
  api.resolveEstablishmentBooking.mockImplementation((_id: string, bookingId: string) =>
    Promise.resolve(mockGetBooking(bookingId) as Booking),
  );
  api.resolvePublicBookingForPayment.mockImplementation((bookingId: string) =>
    Promise.resolve(mockGetBooking(bookingId) as Booking),
  );
  api.openDavipayCheckout.mockResolvedValue(undefined);
});

describe('BookingPaymentModal · simulación de desarrollo', () => {
  it('aclara el origen internacional de la reserva en el encabezado', () => {
    const booking = makeBooking();
    renderModal(booking, { queueLabel: '1 de 3' });

    expect(screen.getByText('Pago con DaviPay · 1 de 3')).toBeTruthy();
  });

  it('cierra el modal con Escape', () => {
    const booking = makeBooking();
    const onClose = vi.fn();
    renderModal(booking, { onClose });

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ofrece pagar después al personal sin cancelar la reserva', () => {
    const booking = makeBooking();
    const onContinue = vi.fn();
    renderModal(booking, { onContinue });

    fireEvent.click(screen.getByRole('button', { name: 'Pagar después' }));

    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('no ofrece pagar después al jugador ni al cerrar la cola', () => {
    const booking = makeBooking();
    renderModal(booking, { audience: 'player', variant: 'embedded' });

    expect(screen.queryByRole('button', { name: 'Pagar después' })).toBeNull();
  });

  it('informa del pago en proceso cuando la pasarela no confirma a tiempo', { timeout: 15000 }, async () => {
    const booking = makeBooking();
    renderModal(booking);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await screen.findByText('Datos de la tarjeta');
    fillCard();
    fireEvent.click(screen.getByText('Pago fallido / pendiente'));
    fireEvent.submit(document.querySelector('form.dash-payment-card-form')!);

    expect(await screen.findByText('Pago en proceso', {}, { timeout: 6000 })).toBeTruthy();
    expect(
      screen.getByText(/El cobro puede tardar unos segundos/),
    ).toBeTruthy();
  });

  it('avisa cuando la reserva se canceló durante el cobro', { timeout: 15000 }, async () => {
    const booking = makeBooking();
    api.resolveEstablishmentBooking.mockResolvedValue({ ...booking, status: 'cancelled' });
    renderModal(booking);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await screen.findByText('Datos de la tarjeta');
    fillCard();
    // La pasarela queda sin confirmar: el estado se resuelve releyendo la reserva.
    fireEvent.click(screen.getByText('Pago fallido / pendiente'));
    fireEvent.submit(document.querySelector('form.dash-payment-card-form')!);

    expect(
      await screen.findByText('Reserva no disponible', {}, { timeout: 6000 }),
    ).toBeTruthy();
    expect(screen.getByText(/ya no está pendiente de pago \(cancelada\)/)).toBeTruthy();
  });

  it('avisa cuando la reserva venció durante el cobro', { timeout: 15000 }, async () => {
    const booking = makeBooking();
    api.resolveEstablishmentBooking.mockResolvedValue({ ...booking, status: 'expired' });
    renderModal(booking);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await screen.findByText('Datos de la tarjeta');
    fillCard();
    // La pasarela queda sin confirmar: el estado se resuelve releyendo la reserva.
    fireEvent.click(screen.getByText('Pago fallido / pendiente'));
    fireEvent.submit(document.querySelector('form.dash-payment-card-form')!);

    expect(
      await screen.findByText(/ya no está pendiente de pago \(vencida\)/, {}, { timeout: 6000 }),
    ).toBeTruthy();
  });

  it('avisa del pago fallido cuando la reserva no queda confirmada', { timeout: 15000 }, async () => {
    const booking = makeBooking();
    const onPaid = vi.fn();
    api.resolveEstablishmentBooking.mockResolvedValue({ ...booking, status: 'cancelled' });
    renderModal(booking, { onPaid });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await screen.findByText('Datos de la tarjeta');
    fillCard();
    fireEvent.submit(document.querySelector('form.dash-payment-card-form')!);

    expect(await screen.findByText('Pago fallido', {}, { timeout: 10000 })).toBeTruthy();
    expect(screen.getByText(/La reserva sigue en pendiente de pago/)).toBeTruthy();
    expect(onPaid).not.toHaveBeenCalled();
  });

  it('cobra en efectivo sin pedir datos de tarjeta', async () => {
    const booking = makeBooking();
    const onPaid = vi.fn();
    renderModal(booking, { onPaid });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await screen.findByRole('option', { name: /Efectivo/ });
    fireEvent.click(screen.getByRole('option', { name: /Efectivo/ }));

    expect(screen.queryByText('Datos de la tarjeta')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pagar ahora' }));

    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1), { timeout: 6000 });
    expect(await screen.findByText('Pago exitoso')).toBeTruthy();
  });
});

describe('BookingPaymentModal · cobro contra la pasarela real', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_PAYMENT_FLOW_MOCK', '0');
    api.startTenantCardPayment.mockResolvedValue(session);
    api.startMyCardPayment.mockResolvedValue(session);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('muestra el error del inicio de cobro sin abrir el desglose', async () => {
    const booking = makeBooking();
    api.startTenantCardPayment.mockRejectedValue(new Error('La pasarela no responde.'));
    renderModal(booking);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    expect(await screen.findByText('La pasarela no responde.')).toBeTruthy();
    expect(screen.queryByText('Total a cobrar')).toBeNull();
    expect(screen.getByRole('button', { name: 'Continuar al pago' })).toBeTruthy();
  });

  it('envía el origen internacional cuando el usuario lo elige', async () => {
    const booking = makeBooking();
    renderModal(booking);

    fireEvent.click(screen.getByRole('radio', { name: 'Internacional' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    await screen.findByText('Total a cobrar');
    expect(api.startTenantCardPayment).toHaveBeenCalledWith('est-1', booking.id, {
      cardOrigin: 'international',
    });
  });

  it('abre el checkout hospedado cuando la pasarela admite tarjetas internacionales', async () => {
    const booking = makeBooking();
    renderModal(booking);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    const open = await screen.findByRole('button', { name: 'Abrir checkout DaviPay' });
    expect(screen.queryByText('Origen de la tarjeta')).toBeNull();

    fireEvent.click(open);

    await waitFor(() => expect(api.openDavipayCheckout).toHaveBeenCalledTimes(1));
    expect(api.openDavipayCheckout.mock.calls[0][0]).toEqual(session);
    expect(api.openDavipayCheckout.mock.calls[0][1]).toBe('onpage');
  });

  it('pide el origen de la tarjeta si la pasarela no admite internacionales', async () => {
    const booking = makeBooking();
    api.startTenantCardPayment.mockResolvedValue({
      ...session,
      internationalCardsAllowed: false,
    });
    renderModal(booking);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    await screen.findByText('Total a cobrar');
    expect(screen.getByText('Origen de la tarjeta')).toBeTruthy();
  });

  it('el jugador cobra con su propio endpoint y no recibe aviso de panel', async () => {
    const booking = makeBooking();
    const onPaid = vi.fn();
    api.resolvePublicBookingForPayment.mockResolvedValue({ ...booking, status: 'confirmed' });
    renderModal(booking, { audience: 'player', variant: 'embedded', onPaid });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir checkout DaviPay' }));

    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1), { timeout: 6000 });
    expect(api.startMyCardPayment).toHaveBeenCalledWith(booking.id, {
      cardOrigin: 'national',
    });
    expect(api.startTenantCardPayment).not.toHaveBeenCalled();
    expect(api.resolvePublicBookingForPayment).toHaveBeenCalledWith(booking.id);
    expect(screen.queryByText('Pago exitoso')).toBeNull();
  });
});
