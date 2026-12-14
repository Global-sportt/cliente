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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking, PaginatedBookings } from '../api/bookings';
import type { PublicUser } from '../api/types';
import { installTransport, type TransportReply } from '../api/testTransport';

const authState = vi.hoisted(() => ({
  status: 'anonymous' as 'anonymous' | 'authenticated' | 'loading',
}));

const player: PublicUser = {
  id: 'player-1',
  email: 'jugadora@example.test',
  status: 'active',
  emailVerified: true,
  displayName: 'Jugadora Uno',
  firstName: 'Jugadora',
  lastName: 'Uno',
  nationalId: null,
  residenceAddress: null,
  residenceCity: null,
  birthDate: null,
  sex: null,
  avatarUrl: null,
  locale: 'es-CO',
  createdAt: '2026-11-01T00:00:00.000Z',
};

const session = (status: typeof authState.status) => ({
  status,
  user: status === 'authenticated' ? player : null,
  login: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
  register: vi.fn(),
});

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => session(authState.status),
  useOptionalAuth: () => session(authState.status),
}));

vi.mock('../auth/useMemberships', () => ({
  useMemberships: () => ({
    memberships: [
      { id: 'est-1', name: 'Sede Norte', slug: 'sede-norte', status: 'active', groups: ['player'] },
    ],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

import App from '../App';
import { ToastProvider } from '../components/ToastProvider';

const OWN = {
  pendingCard: '11111111-1111-4111-8111-111111111111',
  pendingCardOtherVenue: '22222222-2222-4222-8222-222222222222',
  pendingCash: '33333333-3333-4333-8333-333333333333',
  paidCard: '44444444-4444-4444-8444-444444444444',
  failedCard: '55555555-5555-4555-8555-555555555555',
  foreign: '66666666-6666-4666-8666-666666666666',
} as const;

function booking(id: string, overrides: Partial<Booking> = {}): Booking {
  return {
    id,
    publicCode: 'PROPIA-123',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: player.id,
    createdByUserId: player.id,
    startsAt: '2026-12-20T15:00:00.000Z',
    endsAt: '2026-12-20T16:00:00.000Z',
    status: 'pending_payment',
    paymentMethod: 'card',
    totalMinor: '4500000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-13T12:00:00.000Z',
    updatedAt: '2026-12-13T12:00:00.000Z',
    ...overrides,
  };
}

const ownBookings = (): Booking[] => [
  booking(OWN.pendingCard),
  booking(OWN.pendingCardOtherVenue, { establishmentId: 'est-2' }),
  booking(OWN.pendingCash, { paymentMethod: 'cash' }),
  booking(OWN.paidCard, { status: 'confirmed', publicCode: 'PROPIA-PAGADA' }),
  booking(OWN.failedCard, { status: 'expired', publicCode: 'PROPIA-FALLIDA' }),
];

const foreignBooking = booking(OWN.foreign, {
  playerId: 'player-2',
  createdByUserId: 'player-2',
  publicCode: 'AJENA-999',
  totalMinor: '9999999',
});

const venue = {
  id: 'est-1',
  slug: 'sede-norte',
  name: 'Sede Norte',
  city: 'Bogotá',
  address: 'Calle 100 # 15-20',
  contactPhone: '+57 300 123 4567',
  contactEmail: 'hola@sede.test',
  timezone: 'America/Bogota',
  currency: 'COP',
  latitude: 4.65,
  longitude: -74.05,
  distanceKm: null,
  sports: ['futbol'],
  photos: [],
  spaces: [],
};

type Fake = { bookings: Booking[]; meBookingsStatus?: number };

function fakeApi(state: Fake) {
  return (config: { url?: string; params?: Record<string, unknown> }): TransportReply => {
    const url = config.url ?? '';
    const notFound: TransportReply = {
      status: 404,
      data: { status: 404, code: 'NOT_FOUND', message: 'No encontrado' },
    };

    if (url === '/me/bookings' && state.meBookingsStatus) {
      return {
        status: state.meBookingsStatus,
        data: { status: state.meBookingsStatus, code: 'UNAUTHORIZED', message: 'Sin sesión' },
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
      return { status: 200, data: venue };
    }

    if (url === '/establishments/est-1') {
      return {
        status: 200,
        data: {
          id: 'est-1',
          name: 'Sede Norte',
          slug: 'sede-norte',
          timezone: 'America/Bogota',
          currency: 'COP',
          status: 'active',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      };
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
const pendingLookup = () => requestsTo('/me/bookings');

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
    renderApp('/sedes/sede-norte');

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
    state.bookings = [booking(OWN.pendingCash, { paymentMethod: 'cash' })];
    renderApp('/sedes/sede-norte');

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    await waitFor(() => expect(pendingLookup()).toHaveLength(1));
    expect(screen.queryByRole('link', { name: 'Pagar mi reserva' })).toBeNull();
  });

  it('no enlaza una pendiente de tarjeta de otra sede', async () => {
    state.bookings = [booking(OWN.pendingCardOtherVenue, { establishmentId: 'est-2' })];
    renderApp('/sedes/sede-norte');

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    await waitFor(() => expect(pendingLookup()).toHaveLength(1));
    expect(screen.queryByRole('link', { name: 'Pagar mi reserva' })).toBeNull();
  });

  it('no consulta reservas ajenas ni muestra enlace sin sesión', async () => {
    authState.status = 'anonymous';
    renderApp('/sedes/sede-norte');

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Pagar mi reserva' })).toBeNull();
    await waitFor(() => expect(pendingLookup()).toHaveLength(0));
  });

  it('un 401 en la consulta propia no rompe la ficha ni filtra datos', async () => {
    state.meBookingsStatus = 401;
    renderApp('/sedes/sede-norte');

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
    renderApp('/pagar/reserva/no-es-uuid?status=paid');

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
    renderApp('/auth/callback?oauth=success&from=%2F%2Fevil.example%2Fpagar');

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
