/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking, EstablishmentCustomer } from '../../api/venue';

const api = vi.hoisted(() => ({
  sendBookingPaymentLinkEmail: vi.fn(),
  sendBookingPaymentReminder: vi.fn(),
  updateEstablishment: vi.fn(),
  data: {} as Record<string, unknown>,
}));

vi.mock('../../api/bookingPaymentLinkEmail', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/bookingPaymentLinkEmail')>();
  return { ...actual, sendBookingPaymentLinkEmail: api.sendBookingPaymentLinkEmail };
});

vi.mock('../../api/bookingPaymentReminder', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/bookingPaymentReminder')>();
  return { ...actual, sendBookingPaymentReminder: api.sendBookingPaymentReminder };
});

vi.mock('../../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/establishments')>();
  return { ...actual, updateEstablishment: api.updateEstablishment };
});

vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({ venues: [], establishmentId: 'est-1' }),
}));

vi.mock('../../dashboard/useVenueData', () => ({ useVenueData: () => api.data }));

import { ToastProvider } from '../../components/ToastProvider';
import { CreditsPage } from './CreditsPage';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const pendingCard: Booking = {
  id: 'bk-1',
  publicCode: 'R-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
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

const confirmedCash: Booking = {
  ...pendingCard,
  id: 'bk-2',
  publicCode: 'R-2',
  status: 'confirmed',
  paymentMethod: 'cash',
};

const customers: EstablishmentCustomer[] = [
  {
    id: 'player-1',
    displayName: 'Ana Pérez',
    email: 'ana@mock.test',
    bookingsCount: 1,
    lastBookingAt: '2026-12-05T12:00:00.000Z',
  },
];

const readyQuery = <T,>(data: T) => ({
  data,
  isPending: false,
  isError: false,
  isSuccess: true,
  error: null,
});

function baseData(overrides: Record<string, unknown> = {}) {
  return {
    establishmentId: 'est-1',
    today: '2026-12-05',
    timeZone: 'America/Bogota',
    currency: 'COP',
    venues: [{ id: 'est-1', name: 'Sede Norte' }],
    venue: { id: 'est-1', name: 'Sede Norte' },
    courts: [
      {
        id: 'space-1',
        establishmentId: 'est-1',
        name: 'Cancha Norte',
        status: 'active',
        image: 'cancha.jpg',
        sport: 'padel',
      },
    ],
    courtsStatus: 'ready',
    bookings: readyQuery([pendingCard, confirmedCash]),
    customers: readyQuery(customers),
    memberships: readyQuery([]),
    detail: readyQuery({
      id: 'est-1',
      name: 'Sede Norte',
      paymentReminderMessageTemplate: 'Hola {{codigo}}, te esperamos en {{cancha}}.',
    }),
    ...overrides,
  };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/panel/est-1/creditos']}>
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
    api.sendBookingPaymentLinkEmail.mockResolvedValue({
      bookingId: 'bk-1',
      publicCode: 'R-1',
      sentAt: '2026-12-05T12:00:00.000Z',
      nextAllowedAt: '2026-12-05T16:00:00.000Z',
      sentToEmail: 'ana@mock.test',
    });
    api.sendBookingPaymentReminder.mockResolvedValue({
      bookingId: 'bk-1',
      publicCode: 'R-1',
      sentAt: '2026-12-05T12:00:00.000Z',
      nextAllowedAt: '2026-12-05T16:00:00.000Z',
    });
    api.updateEstablishment.mockResolvedValue({
      paymentReminderMessageTemplate: 'Nueva plantilla',
    });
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
