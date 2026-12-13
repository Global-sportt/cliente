/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchEstablishment: vi.fn(),
  fetchPaymentsRecaudo: vi.fn(),
  fetchAllRecaudoMovements: vi.fn(),
  downloadRecaudoXlsx: vi.fn(),
  memberships: [] as Array<{ id: string; name: string; status: string }>,
}));

vi.mock('../api/establishments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/establishments')>()),
  fetchEstablishment: api.fetchEstablishment,
}));

vi.mock('../api/payments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/payments')>()),
  fetchPaymentsRecaudo: api.fetchPaymentsRecaudo,
  fetchAllRecaudoMovements: api.fetchAllRecaudoMovements,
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

vi.mock('../dashboard/useMasterAccess', () => ({
  useMasterAccess: () => ({
    isMaster: false,
    checking: false,
    users: [],
    error: null,
    denied: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ user: { displayName: 'Daniel' }, status: 'authenticated' }),
}));

import { ApiError } from '../api/client';
import type { BookingStatus, PaymentMethod } from '../api/bookings';
import type {
  ListPaymentsQuery,
  PaymentLedgerEntry,
  PaymentsRecaudoResponse,
} from '../api/payments';
import { ToastProvider } from '../components/ToastProvider';
import { CollectionsPage } from './CollectionsPage';

afterEach(cleanup);

const FROM = '2026-12-01';
const TO = '2026-12-10';

function movement(
  id: string,
  day: string,
  status: BookingStatus,
  paymentMethod: PaymentMethod,
  totalMinor: string,
  name: string,
): PaymentLedgerEntry {
  return {
    bookingId: id,
    publicCode: `R-${id}`,
    espacio: { id: 'space-1', name: 'Cancha Norte' },
    jugador: { id: `player-${id}`, displayName: name },
    startsAt: `${day}T15:00:00.000Z`,
    endsAt: `${day}T16:00:00.000Z`,
    status,
    paymentMethod,
    totalMinor,
    currency: 'COP',
    cancelledAt: status === 'cancelled' ? `${day}T16:00:00.000Z` : null,
  };
}

const movements: PaymentLedgerEntry[] = [
  ...Array.from({ length: 10 }, (_, index) =>
    movement(
      `cash-${index + 1}`,
      '2026-12-05',
      'confirmed',
      'cash',
      '1000000',
      `Cliente ${String(index + 1).padStart(2, '0')}`,
    ),
  ),
  movement('cash-11', '2026-12-06', 'confirmed', 'cash', '1000000', 'Cliente 11'),
  movement('transfer-12', '2026-12-05', 'completed', 'transfer', '500000', 'Cliente 12'),
  movement('cancelled-13', '2026-12-05', 'cancelled', 'card', '700000', 'Cliente 13'),
];

function totalsFor(rows: readonly PaymentLedgerEntry[]) {
  const totals = {
    cash: { count: 0, totalMinor: 0 },
    transfer: { count: 0, totalMinor: 0 },
    card: { count: 0, totalMinor: 0 },
  };
  for (const row of rows) {
    if (row.status === 'cancelled') continue;
    const bucket = totals[row.paymentMethod];
    bucket.count += 1;
    bucket.totalMinor += Number(row.totalMinor);
  }
  return {
    cash: { count: totals.cash.count, totalMinor: String(totals.cash.totalMinor) },
    transfer: {
      count: totals.transfer.count,
      totalMinor: String(totals.transfer.totalMinor),
    },
    card: { count: totals.card.count, totalMinor: String(totals.card.totalMinor) },
  };
}

function filteredRows(query: ListPaymentsQuery): PaymentLedgerEntry[] {
  return movements.filter(
    (row) =>
      (!query.status || row.status === query.status) &&
      (!query.paymentMethod || row.paymentMethod === query.paymentMethod),
  );
}

function recaudoResponse(query: ListPaymentsQuery): PaymentsRecaudoResponse {
  const rows = filteredRows(query);
  const start = query.cursor ? 12 : 0;
  const page = rows.slice(start, start + 12);
  const cancelled = rows.filter((row) => row.status === 'cancelled');
  const hasMore = start + 12 < rows.length;
  return {
    from: query.from ?? FROM,
    to: query.to ?? TO,
    timezone: 'America/Bogota',
    currency: 'COP',
    totalsByPaymentMethod: totalsFor(rows),
    cancelledInRange: {
      count: cancelled.length,
      totalMinor: String(
        cancelled.reduce((sum, row) => sum + Number(row.totalMinor), 0),
      ),
    },
    movements: page,
    nextCursor: hasMore ? 'page-2' : null,
    hasMore,
  };
}

function money(minor: number): RegExp {
  const digits = new Intl.NumberFormat('es-CO', {
    maximumFractionDigits: 0,
  }).format(minor / 100);
  return new RegExp(`\\$\\s${digits.replace(/\./g, '\\.')}`);
}

function card(label: string): ReturnType<typeof within> {
  const summary = screen.getByLabelText('Totales por tipo de pago');
  const heading = within(summary).getByText(label);
  return within(heading.closest('article') as HTMLElement);
}

function table(): ReturnType<typeof within> {
  return within(screen.getByRole('table'));
}

function renderPage(initialEntry = '/panel/est-1/recaudo') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/panel/:establishmentId/recaudo" element={<CollectionsPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function renderWithRange() {
  renderPage();
  await screen.findByRole('heading', { name: 'Recaudo' });
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: FROM } });
  fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: TO } });
  await waitFor(() => {
    expect(screen.getAllByText(`${FROM} a ${TO}`).length).toBeGreaterThan(0);
  });
  await screen.findAllByText('Cliente 01');
}

beforeEach(() => {
  api.fetchEstablishment.mockReset();
  api.fetchPaymentsRecaudo.mockReset();
  api.fetchAllRecaudoMovements.mockReset();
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
  api.fetchPaymentsRecaudo.mockImplementation(
    (_id: string, query: ListPaymentsQuery) => Promise.resolve(recaudoResponse(query)),
  );
  api.fetchAllRecaudoMovements.mockResolvedValue(movements);
  api.downloadRecaudoXlsx.mockResolvedValue(undefined);
});

describe('CollectionsPage (Recaudo)', () => {
  it('pinta totales, movimientos y el conteo del periodo', async () => {
    await renderWithRange();

    expect(screen.getByText('12 reservas')).toBeTruthy();
    expect(table().getByText('Cliente 01')).toBeTruthy();
    expect(table().queryByText('Cliente 13')).toBeNull();

    expect(card('Total recaudado').getByText(money(11_500_000))).toBeTruthy();
    expect(card('Total recaudado').getByText('12 reservas que suman')).toBeTruthy();
    expect(card('Efectivo').getByText(money(11_000_000))).toBeTruthy();
    expect(card('Efectivo').getByText('11 reservas')).toBeTruthy();
    expect(card('Transferencia').getByText(money(500_000))).toBeTruthy();
    expect(card('Canceladas').getByText(money(700_000))).toBeTruthy();
    expect(card('Canceladas').getByText('1 reservas no suman')).toBeTruthy();
  });

  it('pagina de 12 en 12 y reinicia al cambiar filtros', async () => {
    await renderWithRange();

    expect(screen.getByText('1–12+')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Anterior' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));

    await waitFor(() => expect(table().getByText('Cliente 13')).toBeTruthy());
    expect(screen.getByText('13–13')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: 'Anterior' }) as HTMLButtonElement).disabled).toBe(
      false,
    );

    fireEvent.change(screen.getByLabelText('Pago'), { target: { value: 'cash' } });

    await waitFor(() => {
      expect(api.fetchPaymentsRecaudo).toHaveBeenLastCalledWith(
        'est-1',
        expect.objectContaining({ paymentMethod: 'cash', cursor: undefined }),
      );
    });
    await waitFor(() => expect(table().getByText('Cliente 11')).toBeTruthy());
    expect(table().queryByText('Cliente 12')).toBeNull();

    fireEvent.change(screen.getByLabelText('Pago'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'cancelled' } });

    await waitFor(() => {
      expect(api.fetchPaymentsRecaudo).toHaveBeenLastCalledWith(
        'est-1',
        expect.objectContaining({ status: 'cancelled' }),
      );
    });
    await waitFor(() => expect(table().getByText('Cliente 13')).toBeTruthy());
    expect(table().queryByText('Cliente 01')).toBeNull();
  });

  it('exporta la página visible y el rango completo', async () => {
    await renderWithRange();

    fireEvent.click(screen.getByRole('button', { name: 'Excel (página)' }));

    await waitFor(() => expect(api.downloadRecaudoXlsx).toHaveBeenCalledTimes(1));
    const [pageRows, , pageName] = api.downloadRecaudoXlsx.mock.calls[0]!;
    expect(pageRows).toHaveLength(12);
    expect(pageName).toBe(
      'recaudo-club-norte-2026-12-01-2026-12-10-pagina-1.xlsx',
    );
    expect(await screen.findByText('Se exportaron 12 reservas de esta página.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Excel (todo el rango)' }));

    // Una llamada alimenta «Clientes fieles» al montar y otra exporta el rango.
    await waitFor(() => expect(api.fetchAllRecaudoMovements).toHaveBeenCalledTimes(2));
    expect(api.fetchAllRecaudoMovements).toHaveBeenLastCalledWith(
      'est-1',
      expect.objectContaining({ from: FROM, to: TO }),
    );
    await waitFor(() => expect(api.downloadRecaudoXlsx).toHaveBeenCalledTimes(2));
    const [rangeRows, , rangeName] = api.downloadRecaudoXlsx.mock.calls[1]!;
    expect(rangeRows).toHaveLength(13);
    expect(rangeName).toBe('recaudo-club-norte-2026-12-01-2026-12-10-completo.xlsx');
    expect(
      await screen.findByText('Se exportaron 13 reservas del periodo filtrado.'),
    ).toBeTruthy();
  });

  it('avisa del rango inválido y no consulta el recaudo', async () => {
    await renderWithRange();
    api.fetchPaymentsRecaudo.mockClear();

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-15' } });

    expect(
      await screen.findByText('La fecha inicial no puede ser posterior a la final.'),
    ).toBeTruthy();
    expect(screen.getByText('No hay reservas con los filtros seleccionados.')).toBeTruthy();
    expect(api.fetchPaymentsRecaudo).not.toHaveBeenCalled();
  });

  it('muestra el error de carga y reintenta', async () => {
    api.fetchPaymentsRecaudo.mockRejectedValueOnce(
      new ApiError(400, { status: 400, code: 'BAD_REQUEST', message: 'No disponible' }),
    );

    renderPage();

    expect(await screen.findByText('No disponible')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect((await screen.findAllByText('Cliente 01')).length).toBeGreaterThan(0);
  });

  it('cambia de sede con el selector de membresías', async () => {
    api.memberships = [
      { id: 'est-1', name: 'Club Norte', status: 'active' },
      { id: 'est-2', name: 'Club Sur', status: 'active' },
    ];

    await renderWithRange();
    expect(screen.getAllByText(/Club Norte/).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText('Establecimiento'), { target: { value: 'est-2' } });

    await waitFor(() => expect(api.fetchEstablishment).toHaveBeenCalledWith('est-2'));
    expect((await screen.findAllByText(/Club Sur/)).length).toBeGreaterThan(0);
  });

  it('consulta el mes elegido y no permite meses futuros', async () => {
    await renderWithRange();

    const monthInput = screen.getByLabelText('Mes') as HTMLInputElement;
    expect(monthInput.max).toBe('2026-12');

    fireEvent.change(monthInput, { target: { value: '2026-11' } });

    await waitFor(() => {
      expect(api.fetchPaymentsRecaudo).toHaveBeenLastCalledWith(
        'est-1',
        expect.objectContaining({ from: '2026-11-01', to: '2026-11-30' }),
      );
    });
  });

  it('abre el detalle con valor original, descuento, final, método y estado', async () => {
    await renderWithRange();

    fireEvent.click(
      screen.getByRole('button', { name: 'Detalle de la reserva R-cash-1' }),
    );

    const dialog = await screen.findByRole('dialog', { name: /Detalle del recaudo/ });
    expect(within(dialog).getByText('Cancha Norte')).toBeTruthy();
    expect(within(dialog).getByText('Valor original')).toBeTruthy();
    expect(within(dialog).getByText('Descuento')).toBeTruthy();
    expect(within(dialog).getByText('Valor final')).toBeTruthy();
    expect(within(dialog).getByText('Método de pago')).toBeTruthy();
    expect(within(dialog).getByText('Efectivo')).toBeTruthy();
    expect(within(dialog).getByText('Confirmada')).toBeTruthy();
    expect(
      within(dialog).getByText(/La API no reporta descuentos en esta reserva/),
    ).toBeTruthy();
  });

  it('calcula clientes fieles por cantidad y valor sin canceladas', async () => {
    await renderWithRange();

    const heading = await screen.findByRole('heading', { name: /Clientes fieles/ });
    const section = heading.closest('section') as HTMLElement;

    expect(within(section).queryByText('Cliente 13')).toBeNull();
    expect(within(section).getByText('Cliente 01')).toBeTruthy();
    expect(within(section).getAllByText(money(1_000_000)).length).toBeGreaterThan(0);
    expect(within(section).getAllByText('1 reserva').length).toBeGreaterThan(0);
  });
});
