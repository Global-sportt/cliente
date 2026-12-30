/** @vitest-environment jsdom */
import {
  sampleData,
  dayCloses,
  readyQuery,
  baseVenueData,
  mockEstablishmentId,
  mockToday,
  makeFechaInput,
  makePagoInput,
  makeEstadoInput,
  makeFechaInput2,
  makePagoInput2,
  makePagoInput3,
  mockId,
  makeConfirmedEntry,
  makeConfirmedEntry2,
  makeLedgerUnavailableError,
  makeDayHasOpenShiftsError,
  makeBaseVenueData,
  makeBaseVenueData2,
  makeBaseVenueData3,
} from './mocks/ReportsPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking, DayClose } from '../../../src/api/venue';
import type { PaymentLedgerEntry } from '../../../src/api/payments';

const api = vi.hoisted(() => ({
  downloadMovementsXlsx: vi.fn(),
  closeDay: vi.fn(),
  reopenDay: vi.fn(),
  fetchLedger: vi.fn(),
  venue: {
    establishmentId: 'est-1' as string | null,
    today: '2026-12-05' as string | null,
  },
}));

const perms = vi.hoisted(() => ({ canViewRecaudo: false, canOverrideDay: false }));

vi.mock('../../../src/dashboard/useVenueContext', () => ({
  useVenueContext: () => ({ venues: [], establishmentId: api.venue.establishmentId }),
}));

vi.mock('../../../src/api/venue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/venue')>();
  return { ...actual, closeDay: api.closeDay, reopenDay: api.reopenDay };
});

vi.mock('../../../src/api/payments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/payments')>();
  return { ...actual, fetchAllRecaudoMovements: api.fetchLedger };
});

vi.mock('../../../src/dashboard/exportMovements', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/dashboard/exportMovements')>();
  return { ...actual, downloadMovementsXlsx: api.downloadMovementsXlsx };
});

const venue = vi.hoisted(() => ({
  data: {} as Record<string, unknown>,
  live: false,
  closes: [] as DayClose[],
}));

vi.mock('../../../src/dashboard/useVenueData', async () => {
  const { useQuery } = await import('@tanstack/react-query');
  const { venueKeys } = await import('../../../src/api/venue');
  return {
    useVenueData: () => {
      const base = venue.data as Record<string, unknown> & {
        establishmentId?: string | null;
        today?: string | null;
      };
      // Con `live`, los cierres salen de react-query para que la invalidación
      // que hace la página tras cerrar o reabrir el día se pueda observar.
      // La clave se construye con la misma factoría que usa `useVenueData`.
      const today = base.today ?? '';
      const from = today ? `${today.slice(0, 7)}-01` : '';
      const liveCloses = useQuery({
        queryKey: venueKeys.dayCloses(base.establishmentId ?? 'none', from, today),
        queryFn: () => Promise.resolve(venue.closes),
        enabled: venue.live && Boolean(base.establishmentId && today),
        retry: false,
      });
      return { ...base, dayCloses: venue.live ? liveCloses : base.dayCloses };
    },
  };
});
vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'establishment:update' ? perms.canOverrideDay : perms.canViewRecaudo,
  }),
}));

import { ReportsPage } from '../../../src/pages/dashboard/ReportsPage';
import { ToastProvider } from '../../../src/components/ToastProvider';
import { ApiError } from '../../../src/api/client';

afterEach(cleanup);

function pageElement(client: QueryClient, initialPath: string) {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <ToastProvider>
          <Routes>
            <Route path="/panel/:id/reportes" element={<ReportsPage />} />
            <Route path="/panel/codigos" element={<p>Página de códigos</p>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function renderPage(initialPath = '/panel/est-1/reportes') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const utils = render(pageElement(client, initialPath));
  return { ...utils, client };
}

function openMovements() {
  fireEvent.click(screen.getByRole('button', { name: 'Ver en pantalla' }));
  return screen.getByRole('dialog');
}

describe('ReportsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.venue.establishmentId = mockEstablishmentId;
    api.venue.today = mockToday;
    venue.data = baseVenueData();
    venue.live = false;
    venue.closes = dayCloses;
    perms.canViewRecaudo = false;
    perms.canOverrideDay = false;
    api.fetchLedger.mockResolvedValue([]);
    api.downloadMovementsXlsx.mockResolvedValue(undefined);
    api.closeDay.mockResolvedValue({});
    api.reopenDay.mockResolvedValue({});
  });

  it('pinta los KPI del mes y el top 10 de clientes MVP con desempate estable', () => {
    renderPage();

    expect(
      within(screen.getByText('Reservas este mes').closest('article')!).getByText('12'),
    ).toBeTruthy();
    expect(screen.getByText('$ 495.000')).toBeTruthy();
    expect(screen.getByText('Clientes con reservas')).toBeTruthy();

    const list = document.querySelector('.dash-mvp-list');
    expect(list).not.toBeNull();
    const rows = Array.from(list!.querySelectorAll('li'));
    expect(rows).toHaveLength(10);
    expect(within(rows[0]).getByText('Ana Uno')).toBeTruthy();
    expect(within(rows[0]).getByText('10 reservas')).toBeTruthy();
    expect(within(rows[8]).getByText('Ivan Nueve')).toBeTruthy();
    expect(within(rows[9]).getByText('Julio Once')).toBeTruthy();
    expect(screen.queryByText('Zoe Diez')).toBeNull();
    expect(screen.queryByText('Karla Doce')).toBeNull();
  });

  it('abre movimientos, filtra por fecha, pago y estado y recalcula el total', () => {
    renderPage();
    const dialog = openMovements();

    expect(within(dialog).getByRole('heading', { name: 'Movimientos de la sede' })).toBeTruthy();
    expect(within(dialog).getByText('12 movimientos · 1–10 visibles')).toBeTruthy();
    expect(within(dialog).getAllByRole('row')).toHaveLength(11);

    fireEvent.change(within(dialog).getByLabelText('Fecha'), makeFechaInput());

    expect(within(dialog).getByText('4 movimientos · 1–4 visibles')).toBeTruthy();
    expect(within(dialog).getAllByRole('row')).toHaveLength(5);
    expect(within(dialog).getByText(/180\.000/)).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Pago'), makePagoInput());

    expect(within(dialog).getByText('2 movimientos · 1–2 visibles')).toBeTruthy();
    expect(within(dialog).getByText(/90\.000/)).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Estado'), makeEstadoInput());

    expect(within(dialog).getByText('1 movimientos · 1–1 visibles')).toBeTruthy();
    expect(
      within(dialog.querySelector('.movements-summary') as HTMLElement).getByText(/45\.000/),
    ).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Fecha'), makeFechaInput2());
    fireEvent.change(within(dialog).getByLabelText('Pago'), makePagoInput2());
    fireEvent.change(within(dialog).getByLabelText('Estado'), makePagoInput2());

    expect(within(dialog).getByText('12 movimientos · 1–10 visibles')).toBeTruthy();
  });

  it('pagina los movimientos de 10 en 10 y respeta los extremos', () => {
    renderPage();
    const dialog = openMovements();

    const previous = within(dialog).getByRole('button', { name: 'Anterior' });
    const next = within(dialog).getByRole('button', { name: 'Siguiente' });

    expect((previous as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).getByText('Página 1 de 2')).toBeTruthy();

    fireEvent.click(next);

    expect(within(dialog).getByText('11–12 de 12')).toBeTruthy();
    expect(within(dialog).getByText('Página 2 de 2')).toBeTruthy();
    expect((next as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(previous);

    expect(within(dialog).getByText('1–10 de 12')).toBeTruthy();
    expect((previous as HTMLButtonElement).disabled).toBe(true);
  });

  it('exporta únicamente las filas filtradas del diálogo', async () => {
    renderPage();
    const dialog = openMovements();

    fireEvent.change(within(dialog).getByLabelText('Pago'), makePagoInput3());
    fireEvent.click(within(dialog).getByRole('button', { name: /Exportar Excel/ }));

    await waitFor(() => expect(api.downloadMovementsXlsx).toHaveBeenCalledTimes(1));

    const [rows, fileName] = api.downloadMovementsXlsx.mock.calls[0] as [
      Array<{ code: string; paymentMethod: string }>,
      string,
    ];
    expect(rows).toHaveLength(9);
    expect(rows.every((row) => row.paymentMethod === 'cash')).toBe(true);
    expect(rows.some((row) => row.code === 'R-ayer-1')).toBe(false);
    expect(fileName).toBe('movimientos-2026-12-05.xlsx');
    expect(await screen.findByText('Se descargaron 9 movimientos.')).toBeTruthy();
  });

  it('muestra el administrador del cierre y abre el diálogo del día correcto', () => {
    renderPage();

    expect(screen.getByText('2026-12-04')).toBeTruthy();
    expect(screen.getByText('Laura Admin')).toBeTruthy();
    expect(screen.getByText('$ 2.410.000')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'Ver movimientos del 2026-12-04' }),
    );

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: 'Movimientos del 2026-12-04' }),
    ).toBeTruthy();
    expect((within(dialog).getByLabelText('Fecha') as HTMLInputElement).value).toBe(
      '2026-12-04',
    );
    expect(within(dialog).getByText('4 movimientos · 1–4 visibles')).toBeTruthy();
  });

  it('usa la moneda del cierre histórico y la de las filas en el diálogo de movimientos', () => {
    const base = baseVenueData();
    const usdBookings = (base.bookings.data as Booking[]).map((booking) => ({
      ...booking,
      currency: 'USD',
    }));
    venue.data = baseVenueData({
      currency: 'COP',
      bookings: readyQuery(usdBookings),
      dayCloses: readyQuery([
        { ...dayCloses[0]!, currency: 'USD', totalMinor: '10000' },
      ]),
    });
    renderPage();

    const closeRow = screen.getByText('2026-12-04').closest('li')!;
    expect(within(closeRow).getByText('$ 100,00')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Ver movimientos del 2026-12-04' }),
    );

    const dialog = screen.getByRole('dialog');
    const summary = dialog.querySelector('.movements-summary') as HTMLElement;
    expect(within(summary).getByText('$ 1.800,00')).toBeTruthy();
    const warning = within(dialog).getByText(/El cierre de ese día registró/);
    expect(warning.textContent).toContain('$ 100,00');
    expect(warning.textContent).toContain('$ 1.800,00');
  });

  it('el CTA de clientes MVP navega a Códigos', () => {
    renderPage();

    fireEvent.click(screen.getAllByRole('link', { name: /Regalar código/ })[0]!);

    expect(screen.getByText('Página de códigos')).toBeTruthy();
  });

  it('cierra y reabre el día de la sede', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno de hoy' }));

    await waitFor(() =>
      expect(api.closeDay).toHaveBeenCalledWith('est-1', '2026-12-05'),
    );

    venue.data = baseVenueData({
      dayCloses: readyQuery([
        ...dayCloses,
        {
          ...dayCloses[0],
          id: mockId,
          date: mockToday,
        },
      ]),
    });

    cleanup();
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Reabrir turno de hoy' }));

    await waitFor(() =>
      expect(api.reopenDay).toHaveBeenCalledWith('est-1', '2026-12-05'),
    );
  });

  it('con report:read pide el ledger bajo demanda y exporta sus filas', async () => {
    perms.canViewRecaudo = true;
    const entry: PaymentLedgerEntry = makeConfirmedEntry();
    api.fetchLedger.mockResolvedValue([entry]);

    renderPage();

    // Bajo demanda: no se pide el ledger hasta abrir los movimientos.
    expect(api.fetchLedger).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Ver en pantalla' }));

    expect(await screen.findByText('Cancha Ledger')).toBeTruthy();
    expect(api.fetchLedger).toHaveBeenCalledWith('est-1', {
      from: '2026-12-01',
      to: '2026-12-05',
    });

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Exportar Excel/ }));

    await waitFor(() => expect(api.downloadMovementsXlsx).toHaveBeenCalled());
    const [rows] = api.downloadMovementsXlsx.mock.calls[0]!;
    const courts = (rows as Array<{ court: string }>).map((row) => row.court);
    expect(courts).toContain('Cancha Ledger');
    expect(courts).not.toContain('Cancha Norte');
  });

  it('muestra el descuento del ledger y los turnos del cierre sin perder importes', async () => {
    perms.canViewRecaudo = true;
    const entry: PaymentLedgerEntry = makeConfirmedEntry2();
    api.fetchLedger.mockResolvedValue([entry]);

    renderPage();

    // El cierre del fixture trae el agregado de turnos de `day-close.service.ts`.
    expect(screen.getByText(/2 turnos ·.*ajustes/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Ver en pantalla' }));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/antes/i)).toBeTruthy();
    const amountCell = within(dialog).getByText(/antes/i).closest('td');
    expect(amountCell?.textContent).toContain('45.000');
    expect(amountCell?.textContent).toContain('50.000');
  });

  it('muestra el error del ledger y se recupera al reintentar', async () => {
    perms.canViewRecaudo = true;
    const entry: PaymentLedgerEntry = makeConfirmedEntry();
    api.fetchLedger.mockRejectedValueOnce(
      new ApiError(500, makeLedgerUnavailableError()),
    );
    api.fetchLedger.mockResolvedValue([entry]);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Ver en pantalla' }));

    const dialog = screen.getByRole('dialog');
    expect(
      await within(dialog).findByText('No se pudo cargar el recaudo.'),
    ).toBeTruthy();
    expect(within(dialog).queryByText('Cargando movimientos del recaudo…')).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Reintentar' }));

    expect(await within(dialog).findByText('Cancha Ledger')).toBeTruthy();
  });

  it('pide el override explícito del dueño cuando el día tiene turnos abiertos', async () => {
    perms.canOverrideDay = true;
    api.closeDay.mockRejectedValue(
      new ApiError(409, makeDayHasOpenShiftsError()),
    );
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno de hoy' }));

    expect(await screen.findByText(/todavía tiene turnos abiertos/)).toBeTruthy();
    // El primer intento no manda el override.
    expect(api.closeDay).toHaveBeenNthCalledWith(1, 'est-1', '2026-12-05');

    api.closeDay.mockReset();
    api.closeDay.mockResolvedValue({ ...dayCloses[0]!, id: mockId, date: mockToday });
    fireEvent.click(
      screen.getByRole('button', { name: 'Cerrar el día con turnos abiertos' }),
    );

    await waitFor(() =>
      expect(api.closeDay).toHaveBeenCalledWith('est-1', '2026-12-05', {
        overrideOpenShifts: true,
      }),
    );
  });

  it('no ofrece el override a quien no es dueño de la sede', async () => {
    perms.canOverrideDay = false;
    api.closeDay.mockRejectedValue(
      new ApiError(409, makeDayHasOpenShiftsError()),
    );
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno de hoy' }));

    expect(await screen.findByText(/Solo el dueño de la sede/)).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Cerrar el día con turnos abiertos' }),
    ).toBeNull();
  });

  it('retira el override cuando la sede o la fecha cambian después del 409', async () => {
    perms.canOverrideDay = true;
    api.closeDay.mockRejectedValue(
      new ApiError(409, makeDayHasOpenShiftsError()),
    );
    const { rerender, client } = renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno de hoy' }));
    expect(await screen.findByText(/todavía tiene turnos abiertos/)).toBeTruthy();

    // Otra sede: el 409 describía la jornada de est-1 y ya no aplica.
    venue.data = baseVenueData(makeBaseVenueData());
    rerender(pageElement(client, sampleData.panelEst1ReportesRoute));

    expect(screen.queryByText(/todavía tiene turnos abiertos/)).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Cerrar el día con turnos abiertos' }),
    ).toBeNull();

    // Otra fecha en la misma sede: tampoco es la jornada que falló.
    venue.data = baseVenueData(makeBaseVenueData2());
    rerender(pageElement(client, sampleData.panelEst1ReportesRoute));

    expect(screen.queryByText(/todavía tiene turnos abiertos/)).toBeNull();

    // De vuelta a la jornada que produjo el 409, el override vuelve a ofrecerse
    // y cierra exactamente esa sede y esa fecha.
    venue.data = baseVenueData();
    rerender(pageElement(client, sampleData.panelEst1ReportesRoute));

    expect(await screen.findByText(/todavía tiene turnos abiertos/)).toBeTruthy();
    api.closeDay.mockReset();
    api.closeDay.mockResolvedValue({ ...dayCloses[0]!, id: mockId, date: mockToday });
    fireEvent.click(
      screen.getByRole('button', { name: 'Cerrar el día con turnos abiertos' }),
    );

    await waitFor(() =>
      expect(api.closeDay).toHaveBeenCalledWith('est-1', '2026-12-05', {
        overrideOpenShifts: true,
      }),
    );
  });

  it('refresca el cierre del día sin remontar la página', async () => {
    venue.live = true;
    venue.closes = dayCloses;
    api.closeDay.mockImplementation(async () => {
      const today = { ...dayCloses[0]!, id: mockId, date: mockToday };
      venue.closes = [...dayCloses, today];
      return today;
    });
    api.reopenDay.mockImplementation(async () => {
      venue.closes = dayCloses;
      return dayCloses[0];
    });

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno de hoy' }));

    expect(
      await screen.findByRole('button', { name: 'Reabrir turno de hoy' }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reabrir turno de hoy' }));

    expect(await screen.findByRole('button', { name: 'Cerrar turno de hoy' })).toBeTruthy();
  });

  it('sin sede activa muestra guiones y deshabilita las acciones', () => {
    venue.data = baseVenueData(makeBaseVenueData3());

    renderPage();

    expect(screen.getAllByText('—')).toHaveLength(3);
    expect(
      (screen.getByRole('button', { name: 'Cerrar turno de hoy' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Ver en pantalla' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: /Exportar Excel/ }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('no encadena un cierre normal con el override en vuelo y limpia la confirmación', async () => {
    perms.canOverrideDay = true;
    api.closeDay.mockRejectedValueOnce(
      new ApiError(409, makeDayHasOpenShiftsError()),
    );
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno de hoy' }));
    expect(await screen.findByText(/todavía tiene turnos abiertos/)).toBeTruthy();

    let resolveOverride: ((value: unknown) => void) | null = null;
    api.closeDay.mockReset();
    api.closeDay.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveOverride = resolve;
        }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Cerrar el día con turnos abiertos' }),
    );
    await waitFor(() => expect(resolveOverride).not.toBeNull());

    // El cierre normal y el override no pueden viajar en paralelo: mientras el
    // override está en vuelo, el botón del hero queda deshabilitado.
    const hero = screen.getByRole('button', {
      name: 'Guardando…',
    }) as HTMLButtonElement;
    expect(hero.disabled).toBe(true);
    fireEvent.click(hero);
    expect(api.closeDay).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cerrando el día…' }));
    expect(api.closeDay).toHaveBeenCalledTimes(1);
    expect(api.closeDay).toHaveBeenCalledWith('est-1', '2026-12-05', {
      overrideOpenShifts: true,
    });

    resolveOverride!({ ...dayCloses[0]!, id: mockId, date: mockToday });

    // El override resolvió el conflicto: la confirmación del 409 desaparece.
    await waitFor(() =>
      expect(screen.queryByText(/todavía tiene turnos abiertos/)).toBeNull(),
    );
  });
});