/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchEstablishment: vi.fn(),
  fetchMonthlyReport: vi.fn(),
  fetchAdminEstablishments: vi.fn(),
  downloadRecaudoXlsx: vi.fn(),
  memberships: [] as Array<{ id: string; name: string; status: string }>,
}));

vi.mock('../api/establishments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/establishments')>()),
  fetchEstablishment: api.fetchEstablishment,
  fetchAdminEstablishments: api.fetchAdminEstablishments,
}));

vi.mock('../api/monthlyReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/monthlyReport')>()),
  fetchMonthlyReport: api.fetchMonthlyReport,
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
import type { MonthlyReportBooking, MonthlyReportResponse } from '../api/monthlyReport';
import { ToastProvider } from '../components/ToastProvider';
import { currentMonth, dateInTimeZone } from '../dashboard/venueTime';
import { CollectionsPage } from './CollectionsPage';

afterEach(cleanup);

/** Mes actual local de la sede: el mismo que la página elige por defecto. */
const NOW_MONTH = currentMonth(dateInTimeZone('America/Bogota'));

function previousMonth(month: string): string {
  const [year, value] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year!, value! - 1, 1));
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
}

const PREV_MONTH = previousMonth(NOW_MONTH);

function booking(
  month: string,
  index: number,
  id: string,
  status: MonthlyReportBooking['status'],
  paymentMethod: MonthlyReportBooking['paymentMethod'],
  finalMinor: string,
  customerName: string,
  extra: Partial<MonthlyReportBooking> = {},
): MonthlyReportBooking {
  const date = `${month}-${String(index).padStart(2, '0')}`;
  return {
    id,
    publicCode: `R-${id}`,
    space: { id: 'space-1', name: 'Cancha Norte' },
    date,
    startTime: '18:00',
    endTime: '19:00',
    startsAt: `${date}T23:00:00.000Z`,
    endsAt: `${date}T00:00:00.000Z`,
    customer: {
      id: `player-${customerName}`,
      displayName: customerName,
      email: `${customerName.replace(/\s+/g, '.')}@example.test`,
    },
    originalMinor: finalMinor,
    discountMinor: '0',
    finalMinor,
    paymentMethod,
    status,
    currency: 'COP',
    ...extra,
  };
}

/**
 * Respuesta del endpoint con el desglose ya calculado por el servidor: las no
 * canceladas (cualquier estado distinto de `cancelled`, `no_show` incluido) por
 * método con su valor final y las canceladas aparte con su valor original. La
 * prueba no rearma esas cifras: las escribe como las devuelve la API.
 */
function reportFor(
  month: string,
  overrides: Partial<MonthlyReportResponse> = {},
): MonthlyReportResponse {
  const bookings: MonthlyReportBooking[] = [
    booking(month, 3, 'cancelled-13', 'cancelled', 'card', '700000', 'Cliente 13'),
    ...Array.from({ length: 11 }, (_, index) =>
      booking(
        month,
        4 + index,
        `cash-${index + 1}`,
        'confirmed',
        'cash',
        '1000000',
        `Cliente ${String(index + 1).padStart(2, '0')}`,
        index === 4
          ? { originalMinor: '1100000', discountMinor: '100000' }
          : {},
      ),
    ),
    booking(month, 15, 'transfer-12', 'completed', 'transfer', '500000', 'Cliente 12'),
    booking(month, 16, 'card-14', 'no_show', 'card', '300000', 'Cliente 14'),
    booking(month, 17, 'cash-1b', 'confirmed', 'cash', '1000000', 'Cliente 01'),
  ];

  return {
    month,
    period: {
      from: `${month}-01`,
      to: `${month}-31`,
      timezone: 'America/Bogota',
      currency: 'COP',
    },
    summary: {
      nonCancelled: {
        count: 14,
        amountMinor: '12800000',
        byPaymentMethod: {
          cash: { count: 12, amountMinor: '12000000' },
          transfer: { count: 1, amountMinor: '500000' },
          card: { count: 1, amountMinor: '300000' },
        },
      },
      cancelled: {
        count: 1,
        amountMinor: '700000',
        byPaymentMethod: {
          cash: { count: 0, amountMinor: '0' },
          transfer: { count: 0, amountMinor: '0' },
          card: { count: 1, amountMinor: '700000' },
        },
      },
    },
    bookings,
    ...overrides,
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
            <Route
              path="/panel/:establishmentId/recaudo"
              element={<CollectionsPage />}
            />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function renderWithData() {
  renderPage();
  await screen.findByRole('heading', { name: 'Recaudo' });
  await table();
}

beforeEach(() => {
  vi.clearAllMocks();
  api.memberships = [
    { id: 'est-1', name: 'Cancha Norte', status: 'active' },
    { id: 'est-2', name: 'Club Sur', status: 'active' },
  ];
  api.fetchEstablishment.mockImplementation((establishmentId: string) =>
    Promise.resolve({
      id: establishmentId,
      name: establishmentId === 'est-2' ? 'Club Sur' : 'Cancha Norte',
      slug: 'sede',
      timezone: 'America/Bogota',
      currency: 'COP',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
    }),
  );
  api.fetchMonthlyReport.mockImplementation((_id: string, month: string) =>
    Promise.resolve(reportFor(month ?? NOW_MONTH)),
  );
  api.downloadRecaudoXlsx.mockResolvedValue(undefined);
});

describe('CollectionsPage (Recaudo mensual)', () => {
  it('pinta el resumen que devuelve el servidor, sin recalcularlo', async () => {
    await renderWithData();

    expect(api.fetchMonthlyReport).toHaveBeenCalledWith('est-1', NOW_MONTH);

    expect(card('Total recaudado').getByText(money(12_800_000))).toBeTruthy();
    expect(card('Total recaudado').getByText('14 reservas que suman')).toBeTruthy();
    expect(card('Efectivo').getByText(money(12_000_000))).toBeTruthy();
    expect(card('Transferencia').getByText(money(500_000))).toBeTruthy();
    // `no_show` suma para la API: la tarjeta solo puede salir del resumen.
    expect(card('Tarjeta').getByText(money(300_000))).toBeTruthy();
    expect(card('Canceladas').getByText(money(700_000))).toBeTruthy();
    expect(card('Canceladas').getByText('1 reservas no suman')).toBeTruthy();
  });

  it('lista las reservas del mes, incluidas las canceladas', async () => {
    await renderWithData();

    const rows = table().getAllByRole('row').slice(1);
    expect(rows).toHaveLength(12);

    const cancelled = rows[0]!;
    expect(within(cancelled).getByText('Cancha Norte')).toBeTruthy();
    expect(within(cancelled).getByText('18:00 – 19:00')).toBeTruthy();
    expect(within(cancelled).getByText('Cliente 13')).toBeTruthy();
    expect(within(cancelled).getByText(money(700_000))).toBeTruthy();
    expect(within(cancelled).getByText('Tarjeta')).toBeTruthy();
    expect(within(cancelled).getByText('Cancelada')).toBeTruthy();
    expect(cancelled.className).toContain('report-row-cancelled');
  });

  it('pagina sobre el mes y filtra la lista sin tocar el resumen', async () => {
    await renderWithData();

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));

    await waitFor(() => expect(table().getByText('Cliente 12')).toBeTruthy());
    expect(table().queryByText('Cliente 13')).toBeNull();
    expect(screen.getByText('13–15')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Estado'), {
      target: { value: 'cancelled' },
    });

    await waitFor(() => expect(table().getByText('Cliente 13')).toBeTruthy());
    expect(table().queryByText('Cliente 12')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Siguiente' })).toBeNull();
    expect(card('Total recaudado').getByText(money(12_800_000))).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Pago'), { target: { value: 'cash' } });

    await waitFor(() =>
      expect(screen.getByText(/No hay reservas con los filtros/)).toBeTruthy(),
    );
  });

  it('consulta el mes elegido y no permite meses futuros', async () => {
    await renderWithData();

    const monthInput = screen.getByLabelText('Mes') as HTMLInputElement;
    expect(monthInput.max).toBe(NOW_MONTH);
    expect(monthInput.value).toBe(NOW_MONTH);

    fireEvent.change(monthInput, { target: { value: PREV_MONTH } });

    await waitFor(() =>
      expect(api.fetchMonthlyReport).toHaveBeenLastCalledWith('est-1', PREV_MONTH),
    );

    // Un mes futuro se recorta al actual antes de consultar: la API nunca
    // recibe un mes que no sea elegible.
    fireEvent.change(monthInput, { target: { value: 'PENDING' } });
    fireEvent.change(monthInput, { target: { value: '2099-01' } });

    await waitFor(() => expect(api.fetchMonthlyReport).toHaveBeenCalledTimes(2));
    expect(api.fetchMonthlyReport).not.toHaveBeenCalledWith('est-1', '2099-01');
    expect(api.fetchMonthlyReport).not.toHaveBeenCalledWith('est-1', 'PENDING');
  });

  it('muestra el detalle con cancha, fecha, horario, cliente, original, descuento, final, método y estado', async () => {
    await renderWithData();

    fireEvent.click(
      screen.getByRole('button', { name: 'Detalle de la reserva R-cash-5' }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: /Detalle del recaudo/,
    });
    expect(within(dialog).getByText('Cancha Norte')).toBeTruthy();
    expect(within(dialog).getByText('18:00 – 19:00')).toBeTruthy();
    expect(within(dialog).getByText('Cliente 05')).toBeTruthy();
    expect(within(dialog).getByText('Valor original')).toBeTruthy();
    expect(within(dialog).getByText(money(1_100_000))).toBeTruthy();
    expect(within(dialog).getByText(money(100_000))).toBeTruthy();
    expect(within(dialog).getByText(money(1_000_000))).toBeTruthy();
    expect(within(dialog).getByText('Método de pago')).toBeTruthy();
    expect(within(dialog).getByText('Efectivo')).toBeTruthy();
    expect(within(dialog).getByText('Confirmada')).toBeTruthy();
  });

  it('explica el descuento vacío cuando la API no lo reporta', async () => {
    await renderWithData();

    fireEvent.click(
      screen.getByRole('button', { name: 'Detalle de la reserva R-cash-1' }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: /Detalle del recaudo/,
    });
    expect(within(dialog).getByText('—')).toBeTruthy();
    expect(
      within(dialog).getByText(/La API no reporta descuentos en esta reserva/),
    ).toBeTruthy();
  });

  it('calcula clientes fieles por cantidad y valor sin canceladas', async () => {
    await renderWithData();

    const heading = await screen.findByRole('heading', { name: /Clientes fieles/ });
    const section = heading.closest('section') as HTMLElement;

    expect(within(section).queryByText('Cliente 13')).toBeNull();
    expect(within(section).getByText('Cliente 01')).toBeTruthy();
    expect(within(section).getByText('2 reservas')).toBeTruthy();
    expect(within(section).getAllByText(money(2_000_000)).length).toBeGreaterThan(0);
  });

  it('exporta la página visible y el mes completo con el resumen de la API', async () => {
    await renderWithData();

    fireEvent.click(screen.getByRole('button', { name: 'Excel (página)' }));

    await waitFor(() => expect(api.downloadRecaudoXlsx).toHaveBeenCalledTimes(1));
    const [pageRows, pageSummary] = api.downloadRecaudoXlsx.mock.calls[0]!;
    expect(pageRows).toHaveLength(12);
    expect(pageSummary).toEqual(
      expect.objectContaining({ total: 128_000, cancelled: 7_000 }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Excel (todo el mes)' }));

    await waitFor(() => expect(api.downloadRecaudoXlsx).toHaveBeenCalledTimes(2));
    const [monthRows, , monthName] = api.downloadRecaudoXlsx.mock.calls[1]!;
    expect(monthRows).toHaveLength(15);
    expect(monthName).toContain('cancha-norte');
    expect(api.fetchMonthlyReport).toHaveBeenCalledTimes(1);
  });

  it('cambia de sede con el selector de membresías', async () => {
    await renderWithData();

    fireEvent.change(screen.getByLabelText('Establecimiento'), {
      target: { value: 'est-2' },
    });

    await waitFor(() =>
      expect(api.fetchMonthlyReport).toHaveBeenLastCalledWith('est-2', NOW_MONTH),
    );
    expect((await screen.findAllByText(/Club Sur/)).length).toBeGreaterThan(0);
  });

  it('muestra el error del reporte y permite reintentar', async () => {
    api.fetchMonthlyReport.mockRejectedValueOnce(
      new ApiError(403, {
        status: 403,
        code: 'REPORT_FORBIDDEN',
        message: 'El resumen mensual está disponible solo para el dueño de la sede.',
      }),
    );

    renderPage();

    expect(await screen.findByText(/solo para el dueño de la sede/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(table().getByText('Cliente 01')).toBeTruthy());
  });
});
