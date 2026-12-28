/** @vitest-environment jsdom */
/**
 * m3ar — recorrido de pago de reserva desde el correo hasta el retorno.
 *
 * Integración de la pila real del portal: App con sus rutas, `PublicBookingPaymentPage`,
 * `BookingPaymentReturnPage`, `VenueDetailPage`, el cliente axios del repo (`request`,
 * sesión, normalización de errores) y los módulos de API sin mocks. Solo se sustituye el
 * transporte HTTP por un doble en memoria que se comporta como la API: `/me/bookings`
 * limitado al jugador de la sesión, 404 para un id ajeno y filtro `status` en servidor.
 *
 * No hay backend real: los datos son fixtures con forma del contrato y el transporte es un
 * adaptador de Axios. No se cobra, no se envía correo y no se llama a ningún servicio externo.
 */
import {
  sampleData,
  player,
  OWN,
  booking,
  ownBookings,
  makeBooking,
  makeNotFoundError,
  mockCode,
  makeHttp200Venue,
  makeActiveStatus,
  makeBookings,
  makeBookings2,
} from './mocks/paymentJourney.integration.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking, PaginatedBookings } from '../../src/api/bookings';

import { installTransport, type TransportReply } from '../api/mocks/testTransport.mock';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const authState = vi.hoisted(() => ({
  status: 'anonymous' as 'anonymous' | 'authenticated' | 'loading',
}));

const session = (status: typeof authState.status) => ({
  status,
  user: status === 'authenticated' ? player : null,
  login: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
  register: vi.fn(),
});

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => session(authState.status),
  useOptionalAuth: () => session(authState.status),
}));

vi.mock('../../src/auth/useMemberships', () => ({
  useMemberships: () => ({
    memberships: [
      { id: initialStateData.establishmentId, name: initialStateData.name2, slug: initialStateData.slug, status: initialStateData.status3, groups: ['player'] },
    ],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

import App from '../../src/App';
import { ToastProvider } from '../../src/components/ToastProvider';

const foreignBooking = booking(OWN.foreign, makeBooking());

type Fake = { bookings: Booking[]; meBookingsStatus?: number };

function fakeApi(state: Fake) {
  return (config: { url?: string; params?: Record<string, unknown> }): TransportReply => {
    const url = config.url ?? '';
    const notFound: TransportReply = makeNotFoundError();

    if (url === '/me/bookings' && state.meBookingsStatus) {
      return {
        status: state.meBookingsStatus,
        data: { status: state.meBookingsStatus, code: mockCode, message: sampleData.message },
      };
    }

    if (url === '/me/bookings') {
      const status = config.params?.status;
      const items = state.bookings.filter(
        (row) => row.playerId === player.id && (!status || row.status === status),
      );
      const page: PaginatedBookings = { items, nextCursor: null, hasMore: false };
      return { status: 200, data: page };
    }

    if (url.startsWith('/me/bookings/')) {
      const id = decodeURIComponent(url.slice('/me/bookings/'.length));
      const row = state.bookings.find((item) => item.id === id);
      // La API nunca devuelve la reserva de otro jugador por id.
      return row && row.playerId === player.id ? { status: 200, data: row } : notFound;
    }

    if (url === '/public/establishments/sede-norte') {
      return makeHttp200Venue();
    }

    if (url === '/establishments/est-1') {
      return makeActiveStatus();
    }

    return notFound;
  };
}

let state: Fake;
let transport: ReturnType<typeof installTransport>;
let client: QueryClient;

function renderApp(path: string) {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const requestsTo = (path: string) =>
  transport.requests.filter((request) => (request.url ?? '') === path);
const pendingLookup = () => requestsTo(sampleData.meBookingsRoute);

beforeEach(() => {
  authState.status = 'authenticated';
  state = { bookings: [...ownBookings(), foreignBooking] };
  transport = installTransport((config) => fakeApi(state)(config));
  // El portal no debe depender de la vista previa ni del mock de pago en estas pruebas.
  vi.stubEnv('VITE_ROUTES_UNPROTECTED', '0');
  vi.stubEnv('VITE_PAYMENT_FLOW_MOCK', '0');
});

afterEach(() => {
  cleanup();
  transport.restore();
  vi.unstubAllEnvs();
});

describe('m3ar ficha pública → pago propio', () => {
  it('enlaza solo la reserva propia pendiente de tarjeta de esa sede', async () => {
    renderApp(sampleData.sedesSedeNorteRoute);

    const link = await screen.findByRole('link', { name: 'Pagar mi reserva' });
    expect(link.getAttribute('href')).toBe(`/pagar/reserva/${OWN.pendingCard}`);
    expect(screen.getAllByRole('link', { name: 'Pagar mi reserva' })).toHaveLength(1);

    // Ni códigos ni importes de la reserva en la ficha.
    expect(screen.queryByText('PROPIA-123')).toBeNull();
    expect(screen.queryByText(/45\.000/)).toBeNull();

    // El filtro de estado lo aplica el servidor y el listado es el del jugador de la sesión.
    const [lookup] = pendingLookup();
    expect(lookup.params).toMatchObject({ status: 'pending_payment', limit: 50 });
    expect(JSON.stringify(lookup.params ?? {})).not.toContain(player.id);
  });

  it('no enlaza una pendiente de esa sede que no es tarjeta', async () => {
    state.bookings = makeBookings();
    renderApp(sampleData.sedesSedeNorteRoute);

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    await waitFor(() => expect(pendingLookup()).toHaveLength(1));
    expect(screen.queryByRole('link', { name: 'Pagar mi reserva' })).toBeNull();
  });

  it('no enlaza una pendiente de tarjeta de otra sede', async () => {
    state.bookings = makeBookings2();
    renderApp(sampleData.sedesSedeNorteRoute);

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    await waitFor(() => expect(pendingLookup()).toHaveLength(1));
    expect(screen.queryByRole('link', { name: 'Pagar mi reserva' })).toBeNull();
  });

  it('no consulta reservas ajenas ni muestra enlace sin sesión', async () => {
    authState.status = 'anonymous';
    renderApp(sampleData.sedesSedeNorteRoute);

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Pagar mi reserva' })).toBeNull();
    await waitFor(() => expect(pendingLookup()).toHaveLength(0));
  });

  it('un 401 en la consulta propia no rompe la ficha ni filtra datos', async () => {
    state.meBookingsStatus = 401;
    renderApp(sampleData.sedesSedeNorteRoute);

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    await waitFor(() => expect(pendingLookup()).toHaveLength(1));
    expect(screen.queryByRole('link', { name: 'Pagar mi reserva' })).toBeNull();
    expect(screen.queryByText(/AJENA/)).toBeNull();
  });
});

describe('m3ar /pagar/reserva/:id', () => {
  it('muestra el pago pendiente con datos de la API, no de la URL', async () => {
    renderApp(`/pagar/reserva/${OWN.pendingCard}?status=paid&total=0&publicCode=MANIPULADO`);

    expect(await screen.findByRole('heading', { name: 'Pago de tu reserva' })).toBeTruthy();
    expect(screen.getAllByText(/PROPIA-123/).length).toBeGreaterThan(0);
    expect(screen.getByText(/45\.000/)).toBeTruthy();
    expect(screen.queryByText(/MANIPULADO/)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Pago de tu reserva' })).toBeTruthy();
    expect(requestsTo(`/me/bookings/${OWN.pendingCard}`)).toHaveLength(1);
  });

  it('un id ajeno responde «no encontramos» sin revelar la reserva ni la query', async () => {
    renderApp(`/pagar/reserva/${OWN.foreign}?publicCode=MANIPULADO&total=1`);

    expect(await screen.findByText(/No encontramos esa reserva/)).toBeTruthy();
    expect(screen.queryByText(/AJENA-999/)).toBeNull();
    expect(screen.queryByText(/MANIPULADO/)).toBeNull();
    expect(screen.queryByText(/99\.999\.900/)).toBeNull();
    expect(requestsTo(`/me/bookings/${OWN.foreign}`)).toHaveLength(1);
  });

  it('rechaza un id que no es UUID sin llamar a la API', async () => {
    renderApp(sampleData.pagarReservaNoEsUuidRoute);

    expect(await screen.findByText(/no tiene un id de reserva válido/)).toBeTruthy();
    expect(transport.requests).toHaveLength(0);
  });

  it('una reserva en efectivo no ofrece cobro digital', async () => {
    renderApp(`/pagar/reserva/${OWN.pendingCash}`);

    expect(await screen.findByText(/no tiene pago digital pendiente/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /pagar/i })).toBeNull();
  });
});

describe('m3ar /reservas/:id (retorno de la pasarela)', () => {
  it('distingue pagado, pendiente y fallido desde la API', async () => {
    renderApp(`/reservas/${OWN.paidCard}`);
    expect(await screen.findByRole('heading', { name: 'Pago confirmado' })).toBeTruthy();
    cleanup();

    renderApp(`/reservas/${OWN.pendingCard}`);
    expect(
      await screen.findByRole('heading', { name: 'Estamos confirmando tu pago' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Reintentar pago' }).getAttribute('href')).toBe(
      `/pagar/reserva/${OWN.pendingCard}`,
    );
    cleanup();

    renderApp(`/reservas/${OWN.failedCard}`);
    expect(
      await screen.findByRole('heading', { name: 'La reserva ya no está activa' }),
    ).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/cargo/);
    expect(screen.getByRole('alert').textContent).not.toMatch(/no se completó|no se confirmó/);
    expect(screen.queryByRole('link', { name: 'Reintentar pago' })).toBeNull();
  });

  it('ignora ?status=paid y mantiene el estado real de la API', async () => {
    renderApp(`/reservas/${OWN.pendingCard}?status=paid&payment=success`);

    expect(
      await screen.findByRole('heading', { name: 'Estamos confirmando tu pago' }),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Pago confirmado' })).toBeNull();
  });

  it('con un id ajeno no muestra la reserva de otra persona', async () => {
    renderApp(`/reservas/${OWN.foreign}?status=paid`);

    expect(await screen.findByText(/No encontramos esa reserva/)).toBeTruthy();
    expect(screen.queryByText(/AJENA-999/)).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Pago confirmado' })).toBeNull();
  });
});

describe('m3ar login y retorno al enlace del correo', () => {
  it('tras autenticarse vuelve a /pagar/reserva/:id del correo', async () => {
    renderApp(`/auth/callback?oauth=success&from=%2Fpagar%2Freserva%2F${OWN.pendingCard}`);

    expect(await screen.findByRole('heading', { name: 'Pago de tu reserva' })).toBeTruthy();
    expect(screen.getByText(/45\.000/)).toBeTruthy();
  });

  it('no acepta un destino externo en from', async () => {
    renderApp(sampleData.authCallbackRoute);

    expect(await screen.findByRole('heading', { name: /Hola, Jugadora/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Pago de tu reserva' })).toBeNull();
  });
});

describe('m3ar sin sesión no consulta la reserva ni se queda cargando', () => {
  it('el enlace del correo pide login con destino, sin llamar a /me/bookings', async () => {
    authState.status = 'anonymous';
    renderApp(`/pagar/reserva/${OWN.pendingCard}?status=paid`);

    expect(await screen.findByText(/Necesitas iniciar sesión/)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Iniciar sesión' }).getAttribute('href'),
    ).toBe('/login');
    expect(screen.queryByRole('heading', { name: 'Pago de tu reserva' })).toBeNull();
    expect(transport.requests).toHaveLength(0);
  });

  it('el retorno de la pasarela pide login, sin llamar a /me/bookings', async () => {
    authState.status = 'anonymous';
    renderApp(`/reservas/${OWN.pendingCard}?status=paid`);

    expect(await screen.findByText(/Necesitas iniciar sesión/)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Pago confirmado' })).toBeNull();
    expect(transport.requests).toHaveLength(0);
  });
});
