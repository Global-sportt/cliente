/** @vitest-environment jsdom */
import {
  confirmedCash,
  readyQuery,
  baseData,
  makeCases,
  makeSendBookingPaymentLinkEmailResponse,
  makeSendBookingPaymentReminderResponse,
  makeEstablishmentResponse,
} from './mocks/CreditsPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const api = vi.hoisted(() => ({
  sendBookingPaymentLinkEmail: vi.fn(),
  sendBookingPaymentReminder: vi.fn(),
  updateEstablishment: vi.fn(),
  data: {} as Record<string, unknown>,
}));

vi.mock('../../../src/api/bookingPaymentLinkEmail', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/bookingPaymentLinkEmail')>();
  return { ...actual, sendBookingPaymentLinkEmail: api.sendBookingPaymentLinkEmail };
});

vi.mock('../../../src/api/bookingPaymentReminder', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/bookingPaymentReminder')>();
  return { ...actual, sendBookingPaymentReminder: api.sendBookingPaymentReminder };
});

vi.mock('../../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/establishments')>();
  return { ...actual, updateEstablishment: api.updateEstablishment };
});

vi.mock('../../../src/dashboard/useVenueContext', () => ({
  useVenueContext: () => ({ venues: [], establishmentId: initialStateData.estId }),
}));

vi.mock('../../../src/dashboard/useVenueData', () => ({ useVenueData: () => api.data }));

import { ToastProvider } from '../../../src/components/ToastProvider';
import { CreditsPage } from '../../../src/pages/dashboard/CreditsPage';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={makeCases()}>
        <ToastProvider>
          <CreditsPage />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CreditsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_PAYMENT_FLOW_MOCK', '0');
    api.data = baseData();
    api.sendBookingPaymentLinkEmail.mockResolvedValue(makeSendBookingPaymentLinkEmailResponse());
    api.sendBookingPaymentReminder.mockResolvedValue(makeSendBookingPaymentReminderResponse());
    api.updateEstablishment.mockResolvedValue(makeEstablishmentResponse());
  });

  it('solo lista reservas con tarjeta pendientes de pago', () => {
    renderPage();

    expect(screen.getByText('R-1')).toBeTruthy();
    expect(screen.getByText('Ana Pérez')).toBeTruthy();
    expect(screen.queryByText('R-2')).toBeNull();
    expect(screen.getByText(/Mostrando 1 reserva por cobrar/)).toBeTruthy();
  });

  it('abre el recordatorio con la plantilla de la sede y lo envía', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Recordatorio push' }));

    expect(
      screen.getByRole('heading', { name: 'Mensaje del recordatorio' }),
    ).toBeTruthy();
    expect(
      screen.getByText('Hola R-1, te esperamos en Cancha Norte.'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Enviar recordatorio push' }));

    await waitFor(() => expect(api.sendBookingPaymentReminder).toHaveBeenCalledTimes(1));
    expect(api.sendBookingPaymentReminder).toHaveBeenCalledWith('est-1', 'bk-1', {
      message: 'Hola {{codigo}}, te esperamos en {{cancha}}.',
    });
    expect(await screen.findByText('Recordatorio enviado')).toBeTruthy();
  });

  it('envía el enlace de pago por correo', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Enlace por correo' }));

    await waitFor(() =>
      expect(api.sendBookingPaymentLinkEmail).toHaveBeenCalledWith('est-1', 'bk-1'),
    );
    expect(
      await screen.findByText(/Enlace enviado a ana@mock.test/),
    ).toBeTruthy();
  });

  it('guarda la plantilla como predeterminada de la sede', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Recordatorio push' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar como predeterminado' }));

    await waitFor(() => expect(api.updateEstablishment).toHaveBeenCalledTimes(1));
    expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
      paymentReminderMessageTemplate: 'Hola {{codigo}}, te esperamos en {{cancha}}.',
    });
    expect(await screen.findByText('Mensaje guardado')).toBeTruthy();
  });

  it('sin reservas por cobrar muestra el estado vacío', () => {
    api.data = baseData({ bookings: readyQuery([confirmedCash]) });
    renderPage();

    expect(
      screen.getByText(/No hay reservas por cobrar en esta sede/),
    ).toBeTruthy();
  });

  it('muestra el error de carga de reservas', () => {
    api.data = baseData({
      bookings: {
        data: undefined,
        isPending: false,
        isError: true,
        isSuccess: false,
        error: new Error('sin conexión'),
      },
    });
    renderPage();

    expect(screen.getByText('No pudimos completar la solicitud.')).toBeTruthy();
  });
});
