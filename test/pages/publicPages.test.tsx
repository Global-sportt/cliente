/** @vitest-environment jsdom */
import {
  sampleData,
  bookingId,
  booking,
  makeConfirmedResolveBookingForPaymentResponse,
  makeExpiredResolveBookingForPaymentResponse,
  makeConfirmedResolveBookingForPaymentResponse2,
  makeInternalError,
  makePendingPaymentFetchBookingTransferInstructionsResponse,
  makeEstablishmentResponse,
  makeResolvePublicBookingForPaymentResponse,
  makeConfirmedResolvePublicBookingForPaymentResponse,
} from './mocks/publicPages.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

import { ApiError } from '../../src/api/client';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const auth = vi.hoisted(() => ({ status: 'anonymous' as 'anonymous' | 'authenticated' | 'loading' }));
const api = vi.hoisted(() => ({
  resolveBookingForPayment: vi.fn(),
  resolvePublicBookingForPayment: vi.fn(),
  fetchEstablishment: vi.fn(),
  fetchBookingTransferInstructions: vi.fn(),
}));

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: auth.status }),
  // Estas páginas se prueban sin proveedor: conservan el camino previo.
  useOptionalAuth: () => null,
}));
vi.mock('../../src/auth/useMemberships', () => ({
  useMemberships: () => ({ memberships: [{ status: initialStateData.status3, groups: ['player'] }], isLoading: false }),
}));
vi.mock('../../src/api/resolveBooking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/resolveBooking')>();
  return {
    ...actual,
    resolveBookingForPayment: api.resolveBookingForPayment,
    resolvePublicBookingForPayment: api.resolvePublicBookingForPayment,
  };
});
vi.mock('../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/establishments')>();
  return { ...actual, fetchEstablishment: api.fetchEstablishment };
});
vi.mock('../../src/api/bookingTransferInstructions', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../src/api/bookingTransferInstructions')>();
  return {
    ...actual,
    fetchBookingTransferInstructions: api.fetchBookingTransferInstructions,
  };
});

import { ToastProvider } from '../../src/components/ToastProvider';
import { AuthCallbackPage } from '../../src/pages/AuthCallbackPage';
import { BookingPaymentReturnPage } from '../../src/pages/BookingPaymentReturnPage';
import { NotFoundPage } from '../../src/pages/NotFoundPage';
import { PublicBookingPaymentPage } from '../../src/pages/PublicBookingPaymentPage';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function LoginProbe() {
  const from = (useLocation().state as { from?: string } | null)?.from;
  return <p>login desde {from}</p>;
}

function renderPublic(element: ReactElement, path = `/reservas/${bookingId}`) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ToastProvider>
          <Routes>
            <Route path="/" element={<p>inicio</p>} />
            <Route path="/login" element={<LoginProbe />} />
            <Route path="/cuenta" element={<p>mi cuenta</p>} />
            <Route path="/panel/:establishmentId/espacios" element={<p>panel destino</p>} />
            <Route path="/reservas/:bookingId" element={element} />
            <Route path="/pagar/reserva/:bookingId" element={<p>pago público</p>} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route element={element}>
              <Route path="/pagar/reserva-publica/:bookingId" element={<p>pago</p>} />
            </Route>
          </Routes>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('NotFoundPage', () => {
  it('muestra el 404 con enlace al inicio', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Esta página no existe' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toBeTruthy();
  });
});

describe('AuthCallbackPage', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_ROUTES_UNPROTECTED', '0');
    auth.status = 'anonymous';
  });

  it('traduce el motivo del error de Google', () => {
    renderPublic(<AuthCallbackPage />, sampleData.authCallbackRoute);

    expect(
      screen.getByRole('heading', { name: 'No pudimos iniciar sesión' }),
    ).toBeTruthy();
    expect(screen.getByText('Cancelaste el inicio de sesión con Google.')).toBeTruthy();
  });

  it('usa un mensaje genérico para un motivo desconocido', () => {
    renderPublic(<AuthCallbackPage />, sampleData.authCallbackRoute2);

    expect(
      screen.getByText('Ocurrió un error al autenticar con Google.'),
    ).toBeTruthy();
  });

  it('espera la sesión y redirige al autenticado', async () => {
    vi.stubEnv('VITE_ROUTES_UNPROTECTED', '0');
    auth.status = 'loading';
    renderPublic(<AuthCallbackPage />, sampleData.authCallbackRoute3);
    expect(screen.getByText('Entrando con Google…')).toBeTruthy();

    cleanup();
    auth.status = 'authenticated';
    renderPublic(<AuthCallbackPage />, sampleData.authCallbackRoute3);
    expect(await screen.findByText('inicio')).toBeTruthy();

    cleanup();
    auth.status = 'anonymous';
    renderPublic(<AuthCallbackPage />, sampleData.authCallbackRoute3);
    expect(
      screen.getByRole('heading', { name: 'No encontramos una sesión activa' }),
    ).toBeTruthy();
  });

  it('conserva el destino al reintentar un OAuth cancelado', () => {
    renderPublic(
      <AuthCallbackPage />,
      sampleData.authCallbackRoute4,
    );

    fireEvent.click(screen.getByRole('link', { name: 'Volver a intentar' }));

    expect(screen.getByText('login desde /cuenta')).toBeTruthy();
  });

  it('vuelve a la ruta de origen tras autenticarse con Google', async () => {
    auth.status = 'authenticated';
    renderPublic(<AuthCallbackPage />, sampleData.authCallbackRoute5);

    expect(await screen.findByText('mi cuenta')).toBeTruthy();
  });

  it('vuelve al panel de origen tras autenticarse con Google', async () => {
    auth.status = 'authenticated';
    renderPublic(
      <AuthCallbackPage />,
      sampleData.authCallbackRoute6,
    );

    expect(await screen.findByText('panel destino')).toBeTruthy();
  });
});

describe('BookingPaymentReturnPage', () => {
  beforeEach(() => {
    api.resolveBookingForPayment.mockReset();
  });

  it('pide un id válido cuando la URL no lo trae', () => {
    renderPublic(<BookingPaymentReturnPage />, sampleData.reservasNoEsUuidRoute);

    expect(screen.getByText('Falta un id de reserva válido en la URL.')).toBeTruthy();
    expect(api.resolveBookingForPayment).not.toHaveBeenCalled();
  });

  it('confirma el pago cuando la reserva ya está liquidada', async () => {
    api.resolveBookingForPayment.mockResolvedValue(makeConfirmedResolveBookingForPaymentResponse());

    renderPublic(<BookingPaymentReturnPage />);

    expect(await screen.findByRole('heading', { name: 'Pago confirmado' })).toBeTruthy();
    expect(screen.getByText('R-1')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Gestionar pago' })).toBeTruthy();
  });

  it('mantiene el estado pendiente y ofrece reintentar', async () => {
    api.resolveBookingForPayment.mockResolvedValue(booking);

    renderPublic(<BookingPaymentReturnPage />);

    expect(
      await screen.findByRole('heading', { name: 'Estamos confirmando tu pago' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Reintentar pago' }).getAttribute('href')).toBe(
      `/pagar/reserva/${bookingId}`,
    );
    expect(screen.getByText(/reserva sigue pendiente de pago/)).toBeTruthy();
  });

  it('no da el pago por fallido cuando la reserva venció o se canceló', async () => {
    api.resolveBookingForPayment.mockResolvedValue(makeExpiredResolveBookingForPaymentResponse());

    renderPublic(<BookingPaymentReturnPage />, `/reservas/${bookingId}`);

    expect(
      await screen.findByRole('heading', { name: 'La reserva ya no está activa' }),
    ).toBeTruthy();
    const alert = screen.getByRole('alert').textContent ?? '';
    expect(alert).not.toMatch(/no se completó|no se confirmó|fall/i);
    expect(alert).toMatch(/cargo/);
    expect(screen.queryByRole('link', { name: 'Reintentar pago' })).toBeNull();
  });

  it('no muestra estado de pago para una reserva sin cobro con tarjeta', async () => {
    api.resolveBookingForPayment.mockResolvedValue(makeConfirmedResolveBookingForPaymentResponse2());

    renderPublic(<BookingPaymentReturnPage />);

    expect(
      await screen.findByRole('heading', { name: 'Estado de tu reserva' }),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Gestionar pago' })).toBeNull();
  });

  it('no filtra el error técnico del gateway al comprobar la reserva', async () => {
    api.resolveBookingForPayment.mockRejectedValue(
      new ApiError(500, makeInternalError()),
    );

    renderPublic(<BookingPaymentReturnPage />);

    expect(
      await screen.findByText(/No pudimos comprobar el estado de tu reserva/, {}, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.queryByText('Internal Server Error')).toBeNull();
  });

  it('informa cuando no encuentra la reserva', async () => {
    api.resolveBookingForPayment.mockRejectedValue(new Error('No existe'));

    renderPublic(<BookingPaymentReturnPage />);

    expect(
      await screen.findByText('No encontramos esa reserva.', {}, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.getByText('No pudimos completar la solicitud.')).toBeTruthy();
  });
});

describe('PublicBookingPaymentPage', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_PAYMENT_FLOW_MOCK', '0');
    api.resolvePublicBookingForPayment.mockReset();
    api.fetchEstablishment.mockReset();
    api.fetchBookingTransferInstructions.mockReset();
    api.fetchBookingTransferInstructions.mockResolvedValue(makePendingPaymentFetchBookingTransferInstructionsResponse());
    api.fetchEstablishment.mockResolvedValue(makeEstablishmentResponse());
  });

  it('rechaza un enlace sin id válido', () => {
    renderPublic(<PublicBookingPaymentPage />, sampleData.pagarReservaPublicaNopeRoute);

    expect(screen.getByText('El enlace no tiene un id de reserva válido.')).toBeTruthy();
  });

  it('muestra el pago embebido de una reserva pendiente con tarjeta', async () => {
    api.resolvePublicBookingForPayment.mockResolvedValue(booking);

    renderPublic(<PublicBookingPaymentPage />, `/pagar/reserva-publica/${bookingId}`);

    expect(await screen.findByRole('heading', { name: 'Pago de tu reserva' })).toBeTruthy();
    expect(screen.getByText('R-1')).toBeTruthy();
    expect(screen.getByText(/Total reserva/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continuar al pago' })).toBeTruthy();
  });

  it('muestra el éxito cuando la reserva ya se pagó', async () => {
    api.resolvePublicBookingForPayment.mockResolvedValue(makeConfirmedResolveBookingForPaymentResponse());

    renderPublic(<PublicBookingPaymentPage />, `/pagar/reserva-publica/${bookingId}`);

    expect(await screen.findByRole('heading', { name: 'Pago exitoso' })).toBeTruthy();
    expect(screen.getByText('$ 45.000')).toBeTruthy();
  });

  it('muestra la llave de transferencia en una reserva pendiente por transferir', async () => {
    api.resolvePublicBookingForPayment.mockResolvedValue(makeResolvePublicBookingForPaymentResponse());

    renderPublic(<PublicBookingPaymentPage />, `/pagar/reserva-publica/${bookingId}`);

    expect(
      await screen.findByRole('heading', { name: 'Paga por transferencia' }),
    ).toBeTruthy();
    expect(screen.getByText('llave-demo-1234')).toBeTruthy();
    expect(api.fetchBookingTransferInstructions).toHaveBeenCalledWith(bookingId);
  });

  it('no pide la llave cuando la reserva es con tarjeta', async () => {
    api.resolvePublicBookingForPayment.mockResolvedValue(booking);

    renderPublic(<PublicBookingPaymentPage />, `/pagar/reserva-publica/${bookingId}`);

    await screen.findByRole('heading', { name: 'Pago de tu reserva' });
    expect(api.fetchBookingTransferInstructions).not.toHaveBeenCalled();
  });

  it('no muestra la llave si la transferencia ya se resolvió', async () => {
    api.resolvePublicBookingForPayment.mockResolvedValue(makeConfirmedResolvePublicBookingForPaymentResponse());

    renderPublic(<PublicBookingPaymentPage />, `/pagar/reserva-publica/${bookingId}`);

    expect(await screen.findByRole('heading', { name: 'Reserva R-1' })).toBeTruthy();
    expect(api.fetchBookingTransferInstructions).not.toHaveBeenCalled();
    expect(screen.queryByText('llave-demo-1234')).toBeNull();
  });

  it('explica cuando la reserva no tiene pago digital pendiente', async () => {
    api.resolvePublicBookingForPayment.mockResolvedValue(makeConfirmedResolveBookingForPaymentResponse2());

    renderPublic(<PublicBookingPaymentPage />, `/pagar/reserva-publica/${bookingId}`);

    expect(await screen.findByRole('heading', { name: 'Reserva R-1' })).toBeTruthy();
    expect(screen.getByText('Esta reserva no tiene pago digital pendiente.')).toBeTruthy();
  });

  it('muestra el error cuando la reserva no existe', async () => {
    api.resolvePublicBookingForPayment.mockRejectedValue(new Error('No existe'));

    renderPublic(<PublicBookingPaymentPage />, `/pagar/reserva-publica/${bookingId}`);

    expect(
      await screen.findByRole('heading', { name: 'Pago de reserva' }, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.getByText(/No encontramos esa reserva/)).toBeTruthy();
  });
});
