/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchEstablishment: vi.fn(),
  fetchSpaces: vi.fn(),
  fetchEstablishmentCustomers: vi.fn(),
  fetchEstablishmentBookings: vi.fn(),
  downloadRecaudoXlsx: vi.fn(),
  memberships: [] as Array<{ id: string; name: string; status: string }>,
}));

vi.mock('../api/establishments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/establishments')>()),
  fetchEstablishment: api.fetchEstablishment,
  fetchSpaces: api.fetchSpaces,
}));

vi.mock('../api/customers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/customers')>()),
  fetchEstablishmentCustomers: api.fetchEstablishmentCustomers,
}));

vi.mock('../api/bookings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/bookings')>()),
  fetchEstablishmentBookings: api.fetchEstablishmentBookings,
}));

vi.mock('../dashboard/exportMovements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../dashboard/exportMovements')>()),
  downloadRecaudoXlsx: api.downloadRecaudoXlsx,
}));

vi.mock('../auth/useMemberships', () => ({
  useMemberships: () => ({
    memberships: api.memberships,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  restoreSession: vi.fn().mockResolvedValue(null),
  setSessionListener: vi.fn(() => () => undefined),
}));

import { ApiError } from '../api/client';
import { AuthProvider } from '../auth/AuthProvider';
import type { Booking, BookingStatus, PaymentMethod } from '../api/bookings';
import type { EstablishmentCustomer } from '../api/customers';
import type { SpaceSummary } from '../api/establishments';
import { ToastProvider } from '../components/ToastProvider';
import { CollectionsPage } from './CollectionsPage';

afterEach(cleanup);

const FROM = '2026-12-01';
const TO = '2026-12-10';

let customerSeq = 0;

function booking(overrides: {
  id: string;
  day: string;
  paymentMethod: PaymentMethod;
  status: BookingStatus;
  totalMinor: string;
  customerName: string;
}): Booking {
  customerSeq += 1;
  const customerId = `player-${customerSeq}`;
  return {
    id: overrides.id,
    publicCode: `R-${overrides.id}`,
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: customerId,
    createdByUserId: 'user-1',
    startsAt: `${overrides.day}T15:00:00.000Z`,
    endsAt: `${overrides.day}T16:00:00.000Z`,
    status: overrides.status,
    paymentMethod: overrides.paymentMethod,
    totalMinor: overrides.totalMinor,
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-11-30T12:00:00.000Z',
    updatedAt: '2026-11-30T12:00:00.000Z',
  };
}

function customer(id: string, name: string): EstablishmentCustomer {
  return {
    id,
    displayName: name,
    email: `${name.toLowerCase().replace(/\s+/g, '.')}@mock.test`,
    bookingsCount: 1,
    lastBookingAt: '2026-12-01T12:00:00.000Z',
  };
}

const spaces: SpaceSummary[] = [
  {
    id: 'space-1',
    name: 'Cancha Norte',
    slug: 'norte',
    sport: 'futbol5',
    slotMinutes: 60,
    bufferMinutes: 0,
    basePriceMinor: '9000000',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    operatingHours: [],
  },
];

/** Siete reservas con todos los estados y medios de pago del recaudo. */
function seedSeven(): { bookings: Booking[]; customers: EstablishmentCustomer[] } {
  customerSeq = 0;
  const rows: Array<{
    id: string;
    day: string;
    paymentMethod: PaymentMethod;
    status: BookingStatus;
    totalMinor: string;
    customerName: string;
  }> = [
    { id: 'a', day: '2026-12-05', paymentMethod: 'cash', status: 'confirmed', totalMinor: '9000000', customerName: 'Ana Uno' },
    { id: 'b', day: '2026-12-05', paymentMethod: 'transfer', status: 'completed', totalMinor: '7000000', customerName: 'Beto Dos' },
    { id: 'c', day: '2026-12-06', paymentMethod: 'card', status: 'checked_in', totalMinor: '5000000', customerName: 'Carla Tres' },
    { id: 'd', day: '2026-12-05', paymentMethod: 'cash', status: 'cancelled', totalMinor: '10000000', customerName: 'Dani Cuatro' },
    { id: 'e', day: '2026-12-06', paymentMethod: 'cash', status: 'pending_payment', totalMinor: '4000000', customerName: 'Eva Cinco' },
    { id: 'f', day: '2026-12-07', paymentMethod: 'cash', status: 'no_show', totalMinor: '3000000', customerName: 'Fede Seis' },
    { id: 'g', day: '2026-12-08', paymentMethod: 'transfer', status: 'expired', totalMinor: '2000000', customerName: 'Gina Siete' },
  ];
  const bookings: Booking[] = [];
  const customers: EstablishmentCustomer[] = [];
  for (const row of rows) {
    const created = booking({ ...row, id: row.id });
    bookings.push(created);
    customers.push(customer(created.playerId, row.customerName));
  }
  return { bookings, customers };
}

function money(minor: number): RegExp {
  const digits = new Intl.NumberFormat('es-CO', {
    maximumFractionDigits: 0,
  }).format(minor / 100);
  return new RegExp(`^\\$\\s${digits.replace(/\./g, '\\.')}$`);
}

function card(label: string): ReturnType<typeof within> {
  const summary = screen.getByLabelText('Totales por tipo de pago');
  const heading = within(summary).getByText(label);
  return within(heading.closest('article') as HTMLElement);
}

function renderPage(initialEntry = '/panel/est-1/recaudo') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route path="/panel/:establishmentId/recaudo" element={<CollectionsPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

async function renderWithRange() {
  renderPage();
  await screen.findByRole('heading', { name: 'Recaudo' });
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: FROM } });
  fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: TO } });
  await waitFor(() => {
    expect(screen.getByText(`${FROM} a ${TO}`)).toBeTruthy();
  });
}

beforeEach(() => {
  api.fetchEstablishment.mockReset();
  api.fetchSpaces.mockReset();
  api.fetchEstablishmentCustomers.mockReset();
  api.fetchEstablishmentBookings.mockReset();
  api.downloadRecaudoXlsx.mockReset();
  api.memberships = [{ id: 'est-1', name: 'Club Norte', status: 'active' }];

  api.fetchEstablishment.mockImplementation((id: string) =>
    Promise.resolve({
      id,
      name: id === 'est-2' ? 'Club Sur' : 'Club Norte',
      slug: 'club',
      timezone: 'America/Bogota',
      currency: 'COP',
      status: 'active',
      address: 'Calle 1',
      phone: null,
      email: null,
      description: null,
      policies: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    }),
  );
  api.fetchSpaces.mockResolvedValue(spaces);
  api.downloadRecaudoXlsx.mockResolvedValue(undefined);
});

describe('CollectionsPage (Recaudo)', () => {
  it('combina los filtros con AND y vuelve a la página 1 al cambiarlos', async () => {
    const { bookings, customers } = seedSeven();
    api.fetchEstablishmentCustomers.mockResolvedValue(customers);
    api.fetchEstablishmentBookings.mockResolvedValue(bookings);

    await renderWithRange();

    expect(screen.getByText('7 reservas')).toBeTruthy();
    expect(screen.getByText('Ana Uno')).toBeTruthy();
    expect(screen.getByText('Gina Siete')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Pago'), { target: { value: 'cash' } });
    expect(screen.queryByText('Beto Dos')).toBeNull();
    expect(screen.getByText('Ana Uno')).toBeTruthy();
    expect(screen.getByText('Dani Cuatro')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'confirmed' } });
    expect(screen.getByText('Ana Uno')).toBeTruthy();
    expect(screen.queryByText('Dani Cuatro')).toBeNull();
    expect(screen.queryByText('Eva Cinco')).toBeNull();
    expect(screen.getByText('1–1 de 1')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Pago'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'all' } });
    expect(screen.getByText('7 reservas')).toBeTruthy();
  });

  it('pagina de 12 en 12 y acota los extremos', async () => {
    customerSeq = 0;
    const bookings: Booking[] = [];
    const customers: EstablishmentCustomer[] = [];
    for (let index = 0; index < 13; index += 1) {
      const row = booking({
        id: `p-${index}`,
        day: '2026-12-05',
        paymentMethod: 'cash',
        status: 'confirmed',
        totalMinor: '1000000',
        customerName: `Jugador ${String(index + 1).padStart(2, '0')}`,
      });
      bookings.push(row);
      customers.push(customer(row.playerId, `Jugador ${String(index + 1).padStart(2, '0')}`));
    }
    api.fetchEstablishmentCustomers.mockResolvedValue(customers);
    api.fetchEstablishmentBookings.mockResolvedValue(bookings);

    await renderWithRange();

    expect(screen.getByText('1–12 de 13')).toBeTruthy();
    expect(screen.getByText('Página 1 de 2')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Anterior' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));

    expect(screen.getByText('13–13 de 13')).toBeTruthy();
    expect(screen.getByText('Página 2 de 2')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(screen.getByText('1–12 de 13')).toBeTruthy();
  });

  it('reinicia a la página 1 cuando cambia un filtro', async () => {
    customerSeq = 0;
    const bookings: Booking[] = [];
    const customers: EstablishmentCustomer[] = [];
    for (let index = 0; index < 20; index += 1) {
      const name = `Jugador ${String(index + 1).padStart(2, '0')}`;
      const row = booking({
        id: `q-${index}`,
        day: '2026-12-05',
        paymentMethod: index % 2 === 0 ? 'cash' : 'card',
        status: 'confirmed',
        totalMinor: '1000000',
        customerName: name,
      });
      bookings.push(row);
      customers.push(customer(row.playerId, name));
    }
    api.fetchEstablishmentCustomers.mockResolvedValue(customers);
    api.fetchEstablishmentBookings.mockResolvedValue(bookings);

    await renderWithRange();
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByText('Página 2 de 2')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Pago'), { target: { value: 'cash' } });

    expect(screen.getByText('Página 1 de 1')).toBeTruthy();
    expect(screen.getByText('1–10 de 10')).toBeTruthy();
  });

  it('resume solo los estados que suman y separa efectivo, transferencia, tarjeta y canceladas', async () => {
    const { bookings, customers } = seedSeven();
    api.fetchEstablishmentCustomers.mockResolvedValue(customers);
    api.fetchEstablishmentBookings.mockResolvedValue(bookings);

    await renderWithRange();

    expect(card('Total recaudado').getByText(money(24_000_000))).toBeTruthy();
    expect(card('Total recaudado').getByText('4 reservas que suman')).toBeTruthy();
    expect(card('Efectivo').getByText(money(12_000_000))).toBeTruthy();
    expect(card('Efectivo').getByText('2 reservas')).toBeTruthy();
    expect(card('Transferencia').getByText(money(7_000_000))).toBeTruthy();
    expect(card('Transferencia').getByText('1 reservas')).toBeTruthy();
    expect(card('Tarjeta').getByText(money(5_000_000))).toBeTruthy();
    expect(card('Canceladas').getByText(money(10_000_000))).toBeTruthy();
    expect(card('Canceladas').getByText('1 reservas no suman')).toBeTruthy();
  });

  it('conserva el caso de 38 reservas por $2.410.000', async () => {
    customerSeq = 0;
    const bookings: Booking[] = [];
    const customers: EstablishmentCustomer[] = [];
    for (let index = 0; index < 38; index += 1) {
      const name = `Cliente ${String(index + 1).padStart(2, '0')}`;
      const row = booking({
        id: `c-${index}`,
        day: '2026-12-05',
        paymentMethod: 'cash',
        status: 'confirmed',
        totalMinor: index < 25 ? '6000000' : '7000000',
        customerName: name,
      });
      bookings.push(row);
      customers.push(customer(row.playerId, name));
    }
    api.fetchEstablishmentCustomers.mockResolvedValue(customers);
    api.fetchEstablishmentBookings.mockResolvedValue(bookings);

    await renderWithRange();

    expect(screen.getAllByText('38 reservas').length).toBeGreaterThan(0);
    expect(card('Total recaudado').getByText(money(241_000_000))).toBeTruthy();
    expect(screen.getByText('1–12 de 38')).toBeTruthy();
  });

  it('exporta solo las filas filtradas con el nombre del periodo', async () => {
    const { bookings, customers } = seedSeven();
    api.fetchEstablishmentCustomers.mockResolvedValue(customers);
    api.fetchEstablishmentBookings.mockResolvedValue(bookings);

    await renderWithRange();
    fireEvent.change(screen.getByLabelText('Pago'), { target: { value: 'cash' } });
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'confirmed' } });

    fireEvent.click(screen.getByRole('button', { name: /Exportar Excel/ }));

    await waitFor(() => expect(api.downloadRecaudoXlsx).toHaveBeenCalledTimes(1));
    const [rows, summary, fileName] = api.downloadRecaudoXlsx.mock.calls[0]!;
    expect(fileName).toBe('recaudo-club-norte-2026-12-01-2026-12-10.xlsx');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      date: '2026-12-05',
      court: 'Cancha Norte',
      client: 'Ana Uno',
      amount: 90000,
      status: 'Confirmada',
      payment: 'Efectivo',
      code: 'R-a',
    });
    expect(summary).toMatchObject({ total: 90000, revenueCount: 1, cash: 90000, cashCount: 1 });
    expect(await screen.findByText('Se exportaron 1 reservas.')).toBeTruthy();
  });

  it('deshabilita el export mientras genera y cuando no hay filas', async () => {
    const { bookings, customers } = seedSeven();
    api.fetchEstablishmentCustomers.mockResolvedValue(customers);
    api.fetchEstablishmentBookings.mockResolvedValue(bookings);

    let finish: (() => void) | undefined;
    api.downloadRecaudoXlsx.mockImplementation(
      () => new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );

    await renderWithRange();
    fireEvent.click(screen.getByRole('button', { name: /Exportar Excel/ }));

    const busy = screen.getByRole('button', { name: /Generando/ }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    expect(api.downloadRecaudoXlsx).toHaveBeenCalledTimes(1);
    expect(api.downloadRecaudoXlsx.mock.calls[0]![0]).toHaveLength(7);

    finish?.();
    await screen.findByRole('button', { name: /Exportar Excel/ });

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-01-05' } });

    expect(await screen.findByText('No hay reservas con los filtros seleccionados.')).toBeTruthy();
    const empty = screen.getByRole('button', { name: /Exportar Excel/ }) as HTMLButtonElement;
    expect(empty.disabled).toBe(true);
  });

  it('muestra el error de carga y reintenta', async () => {
    const { bookings, customers } = seedSeven();
    api.fetchEstablishmentCustomers.mockResolvedValue(customers);
    api.fetchEstablishmentBookings.mockRejectedValue(
      new ApiError(400, { status: 400, code: 'BAD_REQUEST', message: 'No disponible' }),
    );

    renderPage();

    expect(await screen.findByText('No disponible')).toBeTruthy();

    api.fetchEstablishmentBookings.mockReset();
    api.fetchEstablishmentBookings.mockResolvedValue(bookings);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await screen.findByLabelText('Desde');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: FROM } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: TO } });

    expect(await screen.findByText('Ana Uno')).toBeTruthy();
  });

  it('cambia de sede con el selector de membresías', async () => {
    api.memberships = [
      { id: 'est-1', name: 'Club Norte', status: 'active' },
      { id: 'est-2', name: 'Club Sur', status: 'active' },
    ];
    const { bookings, customers } = seedSeven();
    api.fetchEstablishmentCustomers.mockResolvedValue(customers);
    api.fetchEstablishmentBookings.mockResolvedValue(bookings);

    await renderWithRange();
    expect(screen.getByRole('heading', { name: 'Recaudo' })).toBeTruthy();
    expect(screen.getAllByText(/Club Norte/).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText('Establecimiento'), { target: { value: 'est-2' } });

    await waitFor(() => expect(api.fetchEstablishment).toHaveBeenCalledWith('est-2'));
    await waitFor(() =>
      expect(screen.getAllByText(/Club Sur/).length).toBeGreaterThan(0),
    );
  });
});
