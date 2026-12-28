/** @vitest-environment jsdom */
import {
  sampleData,
  reportFor,
  money,
  makeActiveMemberships,
  mockSlug,
  mockCreatedAt,
  makeEstadoInput,
  makePagoInput,
  makeInput,
  makeInput2,
  makeEstablecimientoInput,
  makeReportForbiddenError,
} from './mocks/CollectionsPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const api = vi.hoisted(() => ({
  fetchEstablishment: vi.fn(),
  fetchMonthlyReport: vi.fn(),
  fetchAdminEstablishments: vi.fn(),
  downloadRecaudoXlsx: vi.fn(),
  memberships: [] as Array<{ id: string; name: string; status: string }>,
}));

vi.mock('../../src/api/establishments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/establishments')>()),
  fetchEstablishment: api.fetchEstablishment,
  fetchAdminEstablishments: api.fetchAdminEstablishments,
}));

vi.mock('../../src/api/monthlyReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/monthlyReport')>()),
  fetchMonthlyReport: api.fetchMonthlyReport,
}));

vi.mock('../../src/dashboard/exportMovements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/dashboard/exportMovements')>()),
  downloadRecaudoXlsx: api.downloadRecaudoXlsx,
}));

vi.mock('../../src/auth/useMemberships', () => ({
  useMemberships: () => ({
    memberships: api.memberships,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock('../../src/dashboard/useMasterAccess', () => ({
  useMasterAccess: () => ({
    isMaster: false,
    checking: false,
    users: [],
    error: null,
    denied: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { displayName: initialStateData.displayName }, status: initialStateData.status }),
}));

import { ApiError } from '../../src/api/client';

import { ToastProvider } from '../../src/components/ToastProvider';
import { currentMonth, dateInTimeZone } from '../../src/dashboard/venueTime';
import { CollectionsPage } from '../../src/pages/CollectionsPage';

afterEach(cleanup);

/** Mes actual local de la sede: el mismo que la página elige por defecto. */
const NOW_MONTH = currentMonth(dateInTimeZone(sampleData.americaBogota));

function previousMonth(month: string): string {
  const [year, value] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year!, value! - 1, 1));
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
}

const PREV_MONTH = previousMonth(NOW_MONTH);

/**
 * Respuesta del endpoint con el desglose ya calculado por el servidor: las no
 * canceladas (cualquier estado distinto de `cancelled`, `no_show` incluido) por
 * método con su valor final y las canceladas aparte con su valor original. La
 * prueba no rearma esas cifras: las escribe como las devuelve la API.
 */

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
  api.memberships = makeActiveMemberships();
  api.fetchEstablishment.mockImplementation((establishmentId: string) =>
    Promise.resolve({
      id: establishmentId,
      name: establishmentId === 'est-2' ? 'Club Sur' : 'Cancha Norte',
      slug: mockSlug,
      timezone: sampleData.americaBogota,
      currency: sampleData.currency,
      status: sampleData.status,
      createdAt: mockCreatedAt,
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

    fireEvent.change(screen.getByLabelText('Estado'), makeEstadoInput());

    await waitFor(() => expect(table().getByText('Cliente 13')).toBeTruthy());
    expect(table().queryByText('Cliente 12')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Siguiente' })).toBeNull();
    expect(card('Total recaudado').getByText(money(12_800_000))).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Pago'), makePagoInput());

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
    fireEvent.change(monthInput, makeInput());
    fireEvent.change(monthInput, makeInput2());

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

    fireEvent.change(screen.getByLabelText('Establecimiento'), makeEstablecimientoInput());

    await waitFor(() =>
      expect(api.fetchMonthlyReport).toHaveBeenLastCalledWith('est-2', NOW_MONTH),
    );
    expect((await screen.findAllByText(/Club Sur/)).length).toBeGreaterThan(0);
  });

  it('muestra el error del reporte y permite reintentar', async () => {
    api.fetchMonthlyReport.mockRejectedValueOnce(
      new ApiError(403, makeReportForbiddenError()),
    );

    renderPage();

    expect(await screen.findByText(/solo para el dueño de la sede/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(table().getByText('Cliente 01')).toBeTruthy());
  });
});
