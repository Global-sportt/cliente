/** @vitest-environment jsdom */
import {
  sampleData,
  agenda,
  mockEstablishmentId,
  mockToday,
  makeMemberships,
  mockShiftId,
  mockShiftId2,
  makeWithdrawalResponse,
  mockOpenedByUserId,
  mockStartsAt2,
  mockEndsAt2,
  mockResponsibleUserId2,
  mockClosedAt,
  makeOpenShift,
  mockEstablishmentId2,
  mockList,
  makeClosedShift,
  makeOpenClosedShift,
  makeForbiddenError,
  makeEfectivoContadoInput,
  makeInicioInput,
  makeFinInput,
  makeResponsableInput,
  makeFinInput2,
  makeCajaInicialInput,
  makeShiftOverlapError,
  makeRetiroInput,
  makeQuienRetiraInput,
  makeClosedShift2,
  makeDesdeInput,
  makeHastaInput,
  usdShiftCase,
} from './mocks/ShiftsPage.mock';
import { focusManager, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shiftKeys, type Shift, type ShiftClose } from '../../../src/api/shifts';
import { ApiError } from '../../../src/api/client';
import type { EstablishmentMembership } from '../../../src/api/venue';
import {
  markPendingResolved,
  readPendingState,
  readPendingWithdrawals,
  savePendingWithdrawal,
  type PendingWithdrawal,
} from '../../../src/operacion/shiftPending';

const api = vi.hoisted(() => ({
  fetchShifts: vi.fn(),
  openShift: vi.fn(),
  closeShift: vi.fn(),
  reopenShift: vi.fn(),
  reassign: vi.fn(),
  createWithdrawal: vi.fn(),
  fetchAgenda: vi.fn(),
}));

vi.mock('../../../src/api/shifts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/shifts')>();
  return {
    ...actual,
    fetchShifts: api.fetchShifts,
    openShift: api.openShift,
    closeShift: api.closeShift,
    reopenShift: api.reopenShift,
    reassignShiftResponsible: api.reassign,
    createShiftWithdrawal: api.createWithdrawal,
  };
});

vi.mock('../../../src/api/venue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/venue')>();
  return { ...actual, fetchAgenda: api.fetchAgenda };
});

const perms = vi.hoisted(() => ({
  read: true,
  open: true,
  close: true,
  reopen: true,
  reassign: true,
  agenda: true,
  manageCash: true,
}));

vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) => {
      if (code === 'shift:read') return perms.read;
      if (code === 'shift:open') return perms.open;
      if (code === 'shift:close') return perms.close;
      if (code === 'shift:reopen') return perms.reopen;
      if (code === 'shift:reassign') return perms.reassign;
      if (code === 'establishment:update') return perms.manageCash;
      return perms.agenda;
    },
    snapshot: { isPlatformAdmin: false },
  }),
}));

const venue = vi.hoisted(() => ({
  currency: 'COP',
  establishmentId: 'est-1' as string | null,
  today: '2026-12-05' as string | null,
  timeZone: 'America/Bogota' as string | null,
  memberships: [] as EstablishmentMembership[],
}));

vi.mock('../../../src/dashboard/useVenueData', () => ({
  useVenueData: () => ({
    establishmentId: venue.establishmentId,
    currency: venue.currency,
    today: venue.today,
    timeZone: venue.timeZone,
    memberships: {
      data: venue.memberships,
      isPending: false,
      isError: false,
      isSuccess: true,
      error: null,
      refetch: vi.fn(),
    },
  }),
}));

vi.mock('../../../src/dashboard/useVenueContext', () => ({
  useVenueContext: () => ({ ...venue, venues: [], detail: { data: { currency: venue.currency } } }),
}));

import { ShiftsPage } from '../../../src/pages/dashboard/ShiftsPage';
import { ShiftOverviewPage } from '../../../src/pages/dashboard/ShiftOverviewPage';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  localStorage.clear();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
});

beforeEach(() => {
  localStorage.clear();
  perms.read = true;
  perms.open = true;
  perms.close = true;
  perms.reopen = true;
  perms.reassign = true;
  perms.agenda = true;
  perms.manageCash = true;
  venue.currency = 'COP';
  venue.establishmentId = mockEstablishmentId;
  venue.today = mockToday;
  venue.timeZone = 'America/Bogota';
  venue.memberships = makeMemberships();
  api.fetchShifts.mockResolvedValue([openShift(), closedShift()]);
  api.fetchAgenda.mockResolvedValue(agenda());
  api.openShift.mockImplementation((_id: string, input: unknown) =>
    Promise.resolve({ ...openShift(), ...(input as object) }),
  );
  api.closeShift.mockResolvedValue({
    ...closedShift(),
    id: mockShiftId,
  });
  api.reopenShift.mockResolvedValue({ ...openShift(), id: mockShiftId2 });
  api.reassign.mockResolvedValue(openShift());
  api.createWithdrawal.mockResolvedValue(makeWithdrawalResponse());
});

function closeSnapshot(overrides: Partial<ShiftClose> = {}): ShiftClose {
  return {
    id: 'close-1',
    closedAt: '2026-12-05T23:00:00.000Z',
    closedByUserId: 'user-dora',
    responsibleUserId: 'user-leo',
    reopenedAt: null,
    reopenedByUserId: null,
    bookingsCount: 3,
    noShowCount: 1,
    cancelledCount: 2,
    totalMinor: '75000',
    adjustmentsTotalMinor: '-5000',
    currency: 'COP',
    openingCashMinor: '0',
    cashSalesMinor: '50000',
    withdrawalsTotalMinor: '0',
    refundsTotalMinor: '0',
    shiftTotalMinor: '75000',
    profitMinor: '75000',
    expectedCashMinor: '45000',
    verifiedOpeningCashMinor: null,
    cashCountId: null,
    declaredCashMinor: null,
    declaredAt: null,
    countedCashMinor: '45000',
    cashDifferenceMinor: '0',
    paymentTotals: [
      { paymentMethod: 'cash', bookingsCount: 2, totalMinor: '50000' },
      { paymentMethod: 'transfer', bookingsCount: 1, totalMinor: '25000' },
    ],
    adjustments: [
      { paymentMethod: 'cash', amountMinor: '-5000', reason: 'Devolución' },
    ],
    ...overrides,
  };
}

function openShift(overrides: Partial<Shift> = {}): Shift {
  return {
    id: 'shift-1',
    establishmentId: 'est-1',
    date: '2026-12-05',
    startsAt: '2026-12-05T13:00:00.000Z',
    endsAt: '2026-12-05T17:00:00.000Z',
    status: 'open',
    responsibleUserId: 'user-ana',
    openingVersion: 1,
    pendingCashCountId: null,
    openedAt: '2026-12-04T12:00:00.000Z',
    openedByUserId: 'user-dora',
    closedAt: null,
    closedByUserId: null,
    openingCashMinor: '0',
    cashSalesMinor: '0',
    withdrawalsTotalMinor: '0',
    expectedCashMinor: '0',
    profitMinor: '0',
    closes: [],
    ...overrides,
  };
}

function closedShift(overrides: Partial<Shift> = {}): Shift {
  return openShift({
    id: mockShiftId2,
    startsAt: mockStartsAt2,
    endsAt: mockEndsAt2,
    status: sampleData.status2,
    responsibleUserId: mockResponsibleUserId2,
    closedAt: mockClosedAt,
    closedByUserId: mockOpenedByUserId,
    closes: [closeSnapshot()],
    ...overrides,
  });
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ShiftsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function shiftRow(text: string): HTMLElement {
  const row = screen.getByText(text).closest('tr');
  if (!row) throw new Error(`Sin fila para ${text}`);
  return row;
}

describe('Consultas de turnos', () => {
  function renderOverview(path = '/panel/turnos') {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/panel/turnos" element={<ShiftOverviewPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('abre el reporte del turno elegido y separa el cierre de un turno abierto', async () => {
    renderOverview();
    const closed = await screen.findByText('Cerrado');
    expect(api.fetchShifts).toHaveBeenCalledWith('est-1', '2026-11-06', '2026-12-05');
    expect(api.fetchAgenda).not.toHaveBeenCalled();
    fireEvent.click(within(closed.closest('tr')!).getByRole('button', { name: /Ver caja/ }));
    expect(await screen.findByRole('heading', { name: 'Historial de turnos' })).toBeTruthy();
    expect(screen.getByText('Inasistencias').previousSibling?.textContent).toBe('1');
    expect(screen.getByText('Subtotal de reservas')).toBeTruthy();
    expect(screen.getAllByText('$ 75.000').length).toBeGreaterThan(0);
    expect(screen.getByText('$ 70.000')).toBeTruthy();
    expect(screen.getByText('Ganancia')).toBeTruthy();
    expect(screen.getByText('Efectivo esperado')).toBeTruthy();
    expect(screen.getByText('Diferencia')).toBeTruthy();
    const openRow = screen.getByText('Abierto').closest('tr');
    fireEvent.click(within(openRow!).getByRole('button', { name: /Ver caja/ }));
    expect(screen.getByText(/cuando se cierre el turno/)).toBeTruthy();
    expect(screen.queryByText(/Total del cierre/)).toBeNull();
  });

  it('usa la moneda congelada del cierre aunque la sede tenga otra', async () => {
    api.fetchShifts.mockResolvedValue([
      closedShift({
        openingCashMinor: '5000',
        closes: [
          closeSnapshot({
            currency: 'USD',
            totalMinor: '10000',
            adjustmentsTotalMinor: '0',
            openingCashMinor: '5000',
            cashSalesMinor: '10000',
            withdrawalsTotalMinor: '0',
            profitMinor: '10000',
            expectedCashMinor: '15000',
            countedCashMinor: '15000',
            cashDifferenceMinor: '0',
            paymentTotals: [
              { paymentMethod: 'cash', bookingsCount: 1, totalMinor: '10000' },
            ],
            adjustments: [],
          }),
        ],
      }),
    ]);
    renderOverview();

    const totalLabel = await screen.findByText(/Total del cierre/);
    expect(totalLabel.querySelector('strong')?.textContent).toBe('$ 100,00');
    const openingLabel = screen.getByText('Caja inicial', { selector: 'span' });
    expect(openingLabel.previousElementSibling?.textContent).toBe('$ 50,00');
    expect(screen.getByText('Caja inicial: $ 50,00')).toBeTruthy();
  });

  it('no presenta un cierre reabierto como el resumen vigente', async () => {
    api.fetchShifts.mockResolvedValue([openShift(makeOpenShift())]);
    renderOverview(sampleData.panelTurnosRoute);
    expect(await screen.findByText(/cuando se cierre el turno/)).toBeTruthy();
    expect(screen.queryByText(/Total del cierre/)).toBeNull();
  });

  it('no sustituye un enlace de otra sede por un cierre de la sede actual', async () => {
    renderOverview(sampleData.panelTurnosRoute2);
    expect(await screen.findByText(/turno solicitado no está disponible/)).toBeTruthy();
    expect(screen.queryByText(/Total del cierre/)).toBeNull();
  });

  it('actualiza el historial al modificar un turno y no toca otra sede', async () => {
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: Infinity },
        mutations: { retry: false },
      },
    });
    const otherVenueKey = shiftKeys.list(mockEstablishmentId2, mockList, mockToday);
    const otherVenueShifts = [closedShift(makeClosedShift())];
    client.setQueryData(otherVenueKey, otherVenueShifts);

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ShiftsPage />
          <ShiftOverviewPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Historial de turnos' })).toBeTruthy();
    const historyTable = await screen.findByRole('table', {
      name: /Turnos del más reciente al más antiguo/,
    });
    expect(within(historyTable).getByText('Cerrado')).toBeTruthy();
    expect(api.fetchShifts).toHaveBeenCalledWith('est-1', '2026-12-01', '2026-12-05');
    expect(api.fetchShifts).toHaveBeenCalledWith('est-1', '2026-11-06', '2026-12-05');

    api.reopenShift.mockImplementation(async () => {
      const reopened = closedShift(makeOpenClosedShift());
      api.fetchShifts.mockResolvedValue([openShift(), reopened]);
      return reopened;
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reabrir turno' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Reabrir turno',
      }),
    );

    const updatedHistory = await screen.findByRole('table', {
      name: /Turnos del más reciente al más antiguo/,
    });
    expect(await within(updatedHistory).findByText('Reabierto')).toBeTruthy();
    expect(within(updatedHistory).queryByText('Cerrado')).toBeNull();
    expect(client.getQueryData(otherVenueKey)).toEqual(otherVenueShifts);
    expect(client.getQueryState(otherVenueKey)?.isInvalidated).toBe(false);
  });

  it('revalida el reporte al recuperar el foco y oculta un cierre ya reabierto', async () => {
    renderOverview(sampleData.panelTurnosRoute3);
    expect(await screen.findByText(/Total del cierre/)).toBeTruthy();

    let release: (shifts: Shift[]) => void = () => undefined;
    api.fetchShifts.mockImplementation(
      () =>
        new Promise<Shift[]>((resolve) => {
          release = resolve;
        }),
    );

    focusManager.setFocused(false);
    focusManager.setFocused(true);

    expect(await screen.findByText('Revalidando el cierre del turno…')).toBeTruthy();
    expect(screen.getByRole('table', { name: /Turnos del más reciente al más antiguo/ })).toBeTruthy();
    expect(screen.queryByText(/Total del cierre/)).toBeNull();

    release([
      openShift(),
      closedShift(makeOpenClosedShift()),
    ]);

    expect(await screen.findByText(/cuando se cierre el turno/)).toBeTruthy();
    expect(screen.queryByText(/Total del cierre/)).toBeNull();
    focusManager.setFocused(undefined);
  });

  it('oculta el cierre en caché mientras la revalidación está sin conexión', async () => {
    renderOverview(sampleData.panelTurnosRoute3);
    expect(await screen.findByText(/Total del cierre/)).toBeTruthy();

    onlineManager.setOnline(false);
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    expect(await screen.findByText(/Sin conexión/)).toBeTruthy();
    expect(screen.getByRole('table', { name: /Turnos del más reciente al más antiguo/ })).toBeTruthy();
    expect(screen.queryByText(/Total del cierre/)).toBeNull();
  });

  it('no consulta la caja sin permiso de lectura de turnos', () => {
    perms.read = false;
    renderOverview(sampleData.panelTurnosRoute);
    expect(screen.getByRole('alert').textContent).toContain('No tienes permiso');
    expect(api.fetchShifts).not.toHaveBeenCalled();
  });

  it('distingue la falta de turnos de un error de la API', async () => {
    api.fetchShifts.mockResolvedValue([]);
    renderOverview();
    expect(await screen.findByText(/No hay turnos en los últimos/)).toBeTruthy();
    cleanup();
    api.fetchShifts.mockRejectedValue(new ApiError(403, makeForbiddenError()));
    renderOverview();
    expect((await screen.findByRole('alert')).textContent).toContain('Tu rol no tiene permiso');
  });
});

describe('ShiftsPage', () => {
  it('lista los turnos del día con estado y responsable', async () => {
    renderPage();

    expect(await screen.findByText('Sin cierre')).toBeTruthy();
    expect(screen.getAllByText('Ana Dueña').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Abierto').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Cerrado').length).toBeGreaterThan(0);
    expect(screen.getByText('Cobrado en turnos cerrados').previousSibling?.textContent).toBe(
      '$ 70.000',
    );
  });

  it('formatea el último cierre con la moneda congelada del cierre', async () => {
    api.fetchShifts.mockResolvedValue([
      closedShift({
        openingCashMinor: '5000',
        closes: [
          closeSnapshot({
            currency: 'USD',
            totalMinor: '10000',
            adjustmentsTotalMinor: '0',
          }),
        ],
      }),
    ]);
    renderPage();

    const table = await screen.findByRole('table', { name: /Turnos de hoy/ });
    expect(within(table).getByText('$ 50,00')).toBeTruthy();
    expect(within(table).getByText('$ 100,00 · 3 reservas')).toBeTruthy();
  });

  it('separa el cobrado en turnos cerrados por moneda', async () => {
    api.fetchShifts.mockResolvedValue([
      closedShift(),
      closedShift({
        id: 'shift-usd',
        closes: [
          closeSnapshot({
            id: 'close-usd',
            currency: 'USD',
            totalMinor: '10000',
            adjustmentsTotalMinor: '0',
          }),
        ],
      }),
    ]);
    renderPage();

    await screen.findAllByText('Cerrado');
    await waitFor(() =>
      expect(screen.getByText('Cobrado en turnos cerrados').previousSibling?.textContent).toBe(
        '$ 70.000 · $ 100,00',
      ),
    );
  });

  it('cierra el turno tras confirmar con la versión y totales observados', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText('Efectivo contado (pesos)'), makeEfectivoContadoInput());
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }));

    await waitFor(() =>
      expect(api.closeShift).toHaveBeenCalledWith('est-1', 'shift-1', {
        countedCashMinor: 45000,
        openingVersion: 1,
        withdrawalsTotalMinor: '0',
        cashSalesMinor: '0',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('no completa con cero un conteo omitido', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }));

    expect(within(dialog).getByRole('alert').textContent).toContain(
      'No se completa un conteo omitido con cero',
    );
    expect(api.closeShift).not.toHaveBeenCalled();
  });

  it('conserva exacto un conteo fuera del rango seguro', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText('Efectivo contado (pesos)'), {
      target: { value: '92.233.720.368.547.758' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }));

    await waitFor(() =>
      expect(api.closeShift).toHaveBeenCalledWith('est-1', 'shift-1', {
        countedCashMinor: '92233720368547758',
        openingVersion: 1,
        withdrawalsTotalMinor: '0',
        cashSalesMinor: '0',
      }),
    );
  });

  it('envía cashCountId al verificar una declaración pendiente', async () => {
    api.fetchShifts.mockResolvedValue([
      openShift({
        openingVersion: 2,
        pendingCashCountId: 'count-1',
        cashSalesMinor: '50000',
        withdrawalsTotalMinor: '10000',
      }),
    ]);
    renderPage();
    await screen.findByText(/conteo declarado pendiente/i);

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText('Efectivo contado (pesos)'), {
      target: { value: '30.000' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }));

    await waitFor(() =>
      expect(api.closeShift).toHaveBeenCalledWith('est-1', 'shift-1', {
        countedCashMinor: 30000,
        openingVersion: 2,
        withdrawalsTotalMinor: '10000',
        cashSalesMinor: '50000',
        cashCountId: 'count-1',
      }),
    );
  });

  it('muestra el conteo declarado pendiente tras un 202', async () => {
    api.fetchShifts.mockResolvedValue([openShift()]);
    api.closeShift.mockResolvedValue({
      ...openShift(),
      pendingCashCountId: 'count-1',
    });
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText('Efectivo contado (pesos)'), {
      target: { value: '45.000' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(api.closeShift).toHaveBeenCalled();
    expect(
      (await screen.findByRole('status')).textContent,
    ).toContain('Conteo declarado');
  });

  it('recarga los totales nuevos tras SHIFT_CASH_CHANGED antes de reintentar', async () => {
    api.fetchShifts
      .mockResolvedValueOnce([
        openShift({
          openingVersion: 1,
          cashSalesMinor: '0',
          withdrawalsTotalMinor: '0',
        }),
      ])
      .mockResolvedValue([
        openShift({
          openingVersion: 2,
          cashSalesMinor: '50000',
          withdrawalsTotalMinor: '10000',
        }),
      ]);
    api.closeShift
      .mockRejectedValueOnce(
        new ApiError(409, {
          status: 409,
          code: 'SHIFT_CASH_CHANGED',
          message: 'Cambió la caja. Actualiza el turno y vuelve a contar.',
        }),
      )
      .mockResolvedValueOnce({ ...closedShift(), id: 'shift-1' });
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    let dialog = screen.getByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText('Efectivo contado (pesos)'), {
      target: { value: '45.000' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(api.fetchShifts).toHaveBeenCalledTimes(2));
    expect((await screen.findByRole('status')).textContent).toContain('Cambió la caja');
    expect(api.closeShift).toHaveBeenCalledWith('est-1', 'shift-1', {
      countedCashMinor: 45000,
      openingVersion: 1,
      withdrawalsTotalMinor: '0',
      cashSalesMinor: '0',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    dialog = screen.getByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText('Efectivo contado (pesos)'), {
      target: { value: '50.000' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }));

    await waitFor(() => expect(api.closeShift).toHaveBeenCalledTimes(2));
    expect(api.closeShift).toHaveBeenLastCalledWith('est-1', 'shift-1', {
      countedCashMinor: 50000,
      openingVersion: 2,
      withdrawalsTotalMinor: '10000',
      cashSalesMinor: '50000',
    });
  });

  it('abre un turno con responsable y valida el rango antes de llamar', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Inicio (hora de la sede)'), makeInicioInput());
    fireEvent.change(screen.getByLabelText('Fin (hora de la sede)'), makeFinInput());
    fireEvent.change(screen.getByLabelText('Responsable'), makeResponsableInput());
    fireEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));

    expect(screen.getByRole('alert').textContent).toContain('posterior');
    expect(api.openShift).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Inicio (hora de la sede)'), makeInicioInput());
    fireEvent.change(screen.getByLabelText('Fin (hora de la sede)'), makeFinInput2());
    fireEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));

    await waitFor(() =>
      expect(api.openShift).toHaveBeenCalledWith('est-1', {
        date: '2026-12-05',
        startTime: '20:00',
        endTime: '23:00',
        responsibleUserId: 'user-leo',
        openingCashMinor: 0,
      }),
    );
  });

  it('abre el turno con la caja inicial en pesos', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Inicio (hora de la sede)'), makeInicioInput());
    fireEvent.change(screen.getByLabelText('Fin (hora de la sede)'), makeFinInput2());
    fireEvent.change(screen.getByLabelText('Responsable'), makeResponsableInput());
    fireEvent.change(screen.getByLabelText('Caja inicial (pesos)'), makeCajaInicialInput());
    fireEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));

    await waitFor(() =>
      expect(api.openShift).toHaveBeenCalledWith('est-1', {
        date: '2026-12-05',
        startTime: '20:00',
        endTime: '23:00',
        responsibleUserId: 'user-leo',
        openingCashMinor: 50000,
      }),
    );
  });

  it('muestra el 409 de la API cuando el turno se solapa con otro abierto', async () => {
    api.openShift.mockRejectedValue(
      new ApiError(409, makeShiftOverlapError()),
    );
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Inicio (hora de la sede)'), makeInicioInput());
    fireEvent.change(screen.getByLabelText('Fin (hora de la sede)'), makeFinInput2());
    fireEvent.change(screen.getByLabelText('Responsable'), makeResponsableInput());
    fireEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));

    await waitFor(() => expect(api.openShift).toHaveBeenCalled());
    expect((await screen.findByRole('alert')).textContent).toContain('se solapa');
  });

  it('reabre un turno cerrado con el cierre elegido', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.click(screen.getByRole('button', { name: 'Reabrir turno' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Reabrir turno',
      }),
    );

    await waitFor(() =>
      expect(api.reopenShift).toHaveBeenCalledWith('est-1', 'shift-2', {
        closeId: 'close-1',
      }),
    );
  });

  it('exige fondo verificado para reabrir un cierre histórico', async () => {
    api.fetchShifts.mockResolvedValue([
      closedShift({
        closes: [
          closeSnapshot({ countedCashMinor: null, cashDifferenceMinor: null }),
        ],
      }),
    ]);
    renderPage();
    await screen.findByRole('button', { name: 'Reabrir turno' });

    fireEvent.click(screen.getByRole('button', { name: 'Reabrir turno' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reabrir turno' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('fondo inicial verificado');

    fireEvent.change(within(dialog).getByLabelText('Fondo inicial verificado (pesos)'), {
      target: { value: '50.000' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reabrir turno' }));

    await waitFor(() =>
      expect(api.reopenShift).toHaveBeenCalledWith('est-1', 'shift-2', {
        closeId: 'close-1',
        verifiedOpeningCashMinor: 50000,
      }),
    );
  });

  it('rechaza fondos verificados con solo separadores y acepta cero explícito', async () => {
    api.fetchShifts.mockResolvedValue([
      closedShift({
        closes: [
          closeSnapshot({ countedCashMinor: null, cashDifferenceMinor: null }),
        ],
      }),
    ]);
    renderPage();
    await screen.findByRole('button', { name: 'Reabrir turno' });
    fireEvent.click(screen.getByRole('button', { name: 'Reabrir turno' }));
    const dialog = screen.getByRole('alertdialog');
    const input = within(dialog).getByLabelText(
      'Fondo inicial verificado (pesos)',
    ) as HTMLInputElement;
    const confirm = within(dialog).getByRole('button', {
      name: 'Reabrir turno',
    });

    for (const value of ['.', '...', ' . . ']) {
      fireEvent.change(input, { target: { value } });
      fireEvent.click(confirm);
      expect(within(dialog).getByRole('alert').textContent).toContain(
        'fondo inicial verificado',
      );
      expect(api.reopenShift).not.toHaveBeenCalled();
    }

    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(api.reopenShift).toHaveBeenCalledWith('est-1', 'shift-2', {
        closeId: 'close-1',
        verifiedOpeningCashMinor: 0,
      }),
    );
  });

  it('recarga el historial ante SHIFT_CLOSE_CHANGED y usa el cierre nuevo', async () => {
    api.fetchShifts
      .mockResolvedValueOnce([
        closedShift({
          closes: [closeSnapshot({ id: 'close-1', closedAt: '2026-12-05T23:00:00.000Z' })],
        }),
      ])
      .mockResolvedValue([
        closedShift({
          closes: [closeSnapshot({ id: 'close-2', closedAt: '2026-12-05T23:30:00.000Z' })],
        }),
      ]);
    api.reopenShift
      .mockRejectedValueOnce(
        new ApiError(409, {
          status: 409,
          code: 'SHIFT_CLOSE_CHANGED',
          message: 'El cierre seleccionado ya no está vigente. Actualiza el turno antes de reabrir.',
        }),
      )
      .mockResolvedValueOnce({ ...openShift(), id: 'shift-2' });
    renderPage();
    await screen.findByRole('button', { name: 'Reabrir turno' });

    fireEvent.click(screen.getByRole('button', { name: 'Reabrir turno' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Reabrir turno',
      }),
    );

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(api.fetchShifts).toHaveBeenCalledTimes(2));
    expect(api.reopenShift).toHaveBeenCalledTimes(1);
    expect(api.reopenShift).toHaveBeenCalledWith('est-1', 'shift-2', {
      closeId: 'close-1',
    });
    expect((await screen.findByRole('status')).textContent).toContain(
      'cierre seleccionado ya no está vigente',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reabrir turno' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Reabrir turno',
      }),
    );

    await waitFor(() => expect(api.reopenShift).toHaveBeenCalledTimes(2));
    expect(api.reopenShift).toHaveBeenLastCalledWith('est-1', 'shift-2', {
      closeId: 'close-2',
    });
  });

  it('reasigna el responsable con la versión de apertura', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    const row = shiftRow(sampleData.sinCierre);
    fireEvent.change(within(row).getByRole('combobox'), makeResponsableInput());

    await waitFor(() =>
      expect(api.reassign).toHaveBeenCalledWith('est-1', 'shift-1', {
        openingVersion: 1,
        responsibleUserId: 'user-leo',
      }),
    );
  });

  it('muestra la caja del cierre por medio de pago, ajustes y canceladas', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    const caja = screen.getByRole('region', { name: /Caja del turno cerrado/ });
    expect(within(caja).getByText('Efectivo')).toBeTruthy();
    expect(within(caja).getByText('Transferencia')).toBeTruthy();
    expect(within(caja).getByText('Tarjeta')).toBeTruthy();
    expect(within(caja).getByText('Subtotal de reservas')).toBeTruthy();
    expect(within(caja).getByText('$ 50.000')).toBeTruthy();
    expect(within(caja).getByText('$ 25.000')).toBeTruthy();
    expect(within(caja).getAllByText('$ 75.000').length).toBeGreaterThan(0);
    expect(within(caja).getByText(/Total del cierre:/)).toBeTruthy();
    expect(within(caja).getAllByText('$ 70.000').length).toBeGreaterThan(0);
    expect(within(caja).getByText(/canceladas: 2/)).toBeTruthy();
    expect(within(caja).getByText('Ganancia')).toBeTruthy();
    expect(within(caja).getByText('Efectivo esperado')).toBeTruthy();
    expect(within(caja).getAllByText('$ 45.000').length).toBeGreaterThan(0);
    expect(within(caja).getByText('Diferencia')).toBeTruthy();
  });

  it('registra un retiro con versión y clave persistida', async () => {
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2 })]);
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Retiro (pesos)'), makeRetiroInput());
    fireEvent.change(screen.getByLabelText('Quién retira'), makeQuienRetiraInput());
    fireEvent.click(screen.getByRole('button', { name: 'Registrar retiro' }));

    await waitFor(() =>
      expect(api.createWithdrawal).toHaveBeenCalledWith(
        'est-1',
        'shift-1',
        { openingVersion: 2, amountMinor: 10000, withdrawnByName: 'Caja' },
        expect.any(String),
      ),
    );
    expect(String(api.createWithdrawal.mock.calls[0][3]).length).toBeGreaterThan(0);
  });

  it('conserva la misma clave al reintentar tras perder la respuesta', async () => {
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2 })]);
    api.createWithdrawal
      .mockRejectedValueOnce(new Error('red perdida'))
      .mockResolvedValueOnce({
        id: 'w-1',
        openingVersion: 2,
        amountMinor: '10000',
        withdrawnAt: '2026-12-05T16:00:00.000Z',
        recordedByUserId: 'user-ana',
        withdrawnByUserId: null,
        withdrawnByName: 'Caja',
      });
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Retiro (pesos)'), {
      target: { value: '10.000' },
    });
    fireEvent.change(screen.getByLabelText('Quién retira'), {
      target: { value: 'Caja' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar retiro' }));

    await screen.findByText(/Retiro pendiente de confirmar/);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));

    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(2));
    const first = api.createWithdrawal.mock.calls[0];
    const second = api.createWithdrawal.mock.calls[1];
    expect(second).toEqual(first);
    expect(second[2]).toEqual({
      openingVersion: 2,
      amountMinor: 10000,
      withdrawnByName: 'Caja',
    });
  });

  it('conserva pendientes independientes por clave y confirmar uno no borra el otro', async () => {
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2 })]);
    const first: PendingWithdrawal = {
      key: 'key-a',
      openingVersion: 2,
      amountMinor: 10000,
      withdrawnByName: 'Caja A',
    };
    const second: PendingWithdrawal = {
      key: 'key-b',
      openingVersion: 2,
      amountMinor: 20000,
      withdrawnByName: 'Caja B',
    };
    savePendingWithdrawal('est-1', 'shift-1', first);
    savePendingWithdrawal('est-1', 'shift-1', second);
    renderPage();

    await screen.findByText(/Retiros pendientes de confirmar/);
    expect(screen.getByText(/Caja A/)).toBeTruthy();
    expect(screen.getByText(/Caja B/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Reintentar retiro' })).toHaveLength(2);

    const firstItem = screen.getByText(/Caja A/).closest('li')!;
    fireEvent.click(within(firstItem).getByRole('button', { name: 'Reintentar retiro' }));

    await waitFor(() =>
      expect(api.createWithdrawal).toHaveBeenCalledWith(
        'est-1',
        'shift-1',
        { openingVersion: 2, amountMinor: 10000, withdrawnByName: 'Caja A' },
        'key-a',
      ),
    );
    await waitFor(() => expect(screen.queryByText(/Caja A/)).toBeNull());
    expect(screen.getByText(/Caja B/)).toBeTruthy();
    expect(readPendingWithdrawals('est-1', 'shift-1')).toEqual([second]);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(2));
    expect(api.createWithdrawal).toHaveBeenLastCalledWith(
      'est-1',
      'shift-1',
      { openingVersion: 2, amountMinor: 20000, withdrawnByName: 'Caja B' },
      'key-b',
    );
    await waitFor(() =>
      expect(screen.getByLabelText('Retiro (pesos)')).toBeTruthy(),
    );
    expect(readPendingWithdrawals('est-1', 'shift-1')).toEqual([]);
  });

  it('no envía el retiro si no puede persistir la clave recuperable', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cuota');
    });
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2 })]);
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Retiro (pesos)'), {
      target: { value: '10.000' },
    });
    fireEvent.change(screen.getByLabelText('Quién retira'), {
      target: { value: 'Caja' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar retiro' }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(
        'No se pudo guardar la clave del retiro',
      ),
    );
    expect(api.createWithdrawal).not.toHaveBeenCalled();
    expect(screen.queryByText(/Retiro pendiente de confirmar/)).toBeNull();
    expect(screen.getByLabelText('Retiro (pesos)')).toBeTruthy();
    setItem.mockRestore();
  });

  it('no pierde el pendiente en memoria si un refetch no puede leer el almacenamiento', async () => {
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2 })]);
    api.createWithdrawal.mockRejectedValueOnce(new Error('red perdida'));
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Retiro (pesos)'), {
      target: { value: '10.000' },
    });
    fireEvent.change(screen.getByLabelText('Quién retira'), {
      target: { value: 'Caja' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar retiro' }));
    await screen.findByText(/Retiro pendiente de confirmar/);
    const firstCall = api.createWithdrawal.mock.calls[0];

    const keySpy = vi.spyOn(Storage.prototype, 'key').mockImplementation(() => {
      throw new Error('lectura bloqueada');
    });
    api.fetchShifts.mockResolvedValue([
      openShift({ openingVersion: 2, openingCashMinor: '12345' }),
    ]);
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await waitFor(() => expect(api.fetchShifts).toHaveBeenCalledTimes(2));
    await screen.findByText('Caja inicial: $ 12.345');
    expect(keySpy).toHaveBeenCalled();
    expect(
      screen.getByText(/No se pudieron leer los retiros pendientes/),
    ).toBeTruthy();

    expect(screen.getByRole('button', { name: 'Reintentar retiro' })).toBeTruthy();
    expect(screen.getByText(/Retiro pendiente de confirmar/)).toBeTruthy();

    api.createWithdrawal.mockResolvedValueOnce({
      id: 'w-1',
      openingVersion: 2,
      amountMinor: '10000',
      withdrawnAt: '2026-12-05T16:00:00.000Z',
      recordedByUserId: 'user-ana',
      withdrawnByUserId: null,
      withdrawnByName: 'Caja',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(2));
    expect(api.createWithdrawal.mock.calls[1]).toEqual(firstCall);
    keySpy.mockRestore();
  });

  it('muestra el error en el panel de retiro pendiente sin perder la clave', async () => {
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2 })]);
    savePendingWithdrawal('est-1', 'shift-1', {
      key: 'key-pending',
      openingVersion: 2,
      amountMinor: 10000,
      withdrawnByName: 'Caja',
    });
    api.createWithdrawal.mockRejectedValueOnce(
      new ApiError(409, {
        status: 409,
        code: 'SHIFT_OPENING_CHANGED',
        message: 'El turno se reabrió; concilia la entrega física antes de reintentar.',
      }),
    );
    renderPage();
    await screen.findByText(/Retiro pendiente de confirmar/);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'concilia la entrega física',
    );
    expect(screen.getByRole('button', { name: 'Reintentar retiro' })).toBeTruthy();
    expect(readPendingWithdrawals('est-1', 'shift-1')).toHaveLength(1);
  });

  it('bloquea un retiro nuevo si falla la lectura inicial y recupera claves al reintentar', async () => {
    savePendingWithdrawal('est-1', 'shift-1', {
      key: 'key-a',
      openingVersion: 2,
      amountMinor: 10000,
      withdrawnByName: 'Caja',
    });
    const keySpy = vi.spyOn(Storage.prototype, 'key').mockImplementation(() => {
      throw new Error('lectura bloqueada');
    });
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2 })]);
    renderPage();
    await screen.findByText(/Caja inicial: \$ 0/);
    expect(
      screen.getByText(/No se pudieron leer los retiros pendientes/),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Registrar retiro' })).toBeNull();
    expect(screen.queryByLabelText('Retiro (pesos)')).toBeNull();

    keySpy.mockRestore();
    expect(screen.queryByRole('button', { name: 'Registrar retiro' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar lectura' }));

    await screen.findByText(/Retiro pendiente de confirmar/);
    expect(screen.getByRole('button', { name: 'Reintentar retiro' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Registrar retiro' })).toBeNull();
    expect(readPendingWithdrawals('est-1', 'shift-1')).toHaveLength(1);
  });

  it('conserva la clave si el reintento recibe 403 tras una respuesta perdida', async () => {
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2 })]);
    const created = {
      id: 'w-1',
      openingVersion: 2,
      amountMinor: '10000',
      withdrawnAt: '2026-12-05T16:00:00.000Z',
      recordedByUserId: 'user-ana',
      withdrawnByUserId: null,
      withdrawnByName: 'Caja',
    };
    api.createWithdrawal
      .mockRejectedValueOnce(new Error('red perdida'))
      .mockRejectedValueOnce(
        new ApiError(403, {
          status: 403,
          code: 'SHIFT_WITHDRAWAL_FORBIDDEN',
          message: 'Sin permiso para reintentar el retiro.',
        }),
      )
      .mockResolvedValueOnce(created);
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Retiro (pesos)'), {
      target: { value: '10.000' },
    });
    fireEvent.change(screen.getByLabelText('Quién retira'), {
      target: { value: 'Caja' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar retiro' }));
    await screen.findByText(/Retiro pendiente de confirmar/);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    expect(
      await screen.findByText(/Sin permiso para reintentar el retiro/),
    ).toBeTruthy();
    expect(readPendingWithdrawals('est-1', 'shift-1')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Reintentar retiro' })).toBeTruthy();
    expect(api.createWithdrawal).toHaveBeenCalledTimes(2);
    expect(api.createWithdrawal.mock.calls[1]).toEqual(
      api.createWithdrawal.mock.calls[0],
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(3));
    expect(api.createWithdrawal.mock.calls[2]).toEqual(
      api.createWithdrawal.mock.calls[0],
    );
    await waitFor(() =>
      expect(readPendingWithdrawals('est-1', 'shift-1')).toEqual([]),
    );
  });

  it('conserva la operación incierta ante 400 y 404 del reintento y solo la cierra al confirmar', async () => {
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2 })]);
    const created = {
      id: 'w-1',
      openingVersion: 2,
      amountMinor: '10000',
      withdrawnAt: '2026-12-05T16:00:00.000Z',
      recordedByUserId: 'user-ana',
      withdrawnByUserId: null,
      withdrawnByName: 'Caja',
    };
    api.createWithdrawal
      .mockRejectedValueOnce(new Error('red perdida'))
      .mockRejectedValueOnce(
        new ApiError(400, {
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Validación del reintento.',
        }),
      )
      .mockRejectedValueOnce(
        new ApiError(404, {
          status: 404,
          code: 'SHIFT_NOT_FOUND',
          message: 'Turno no encontrado en el reintento.',
        }),
      )
      .mockResolvedValueOnce(created);
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Retiro (pesos)'), {
      target: { value: '10.000' },
    });
    fireEvent.change(screen.getByLabelText('Quién retira'), {
      target: { value: 'Caja' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar retiro' }));
    await screen.findByText(/Retiro pendiente de confirmar/);
    const firstCall = api.createWithdrawal.mock.calls[0];

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await screen.findByText(/Validación del reintento/);
    expect(readPendingWithdrawals('est-1', 'shift-1')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Reintentar retiro' })).toBeTruthy();
    expect(api.createWithdrawal.mock.calls[1]).toEqual(firstCall);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await screen.findByText(/Turno no encontrado en el reintento/);
    expect(readPendingWithdrawals('est-1', 'shift-1')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Reintentar retiro' })).toBeTruthy();
    expect(api.createWithdrawal.mock.calls[2]).toEqual(firstCall);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(4));
    expect(api.createWithdrawal.mock.calls[3]).toEqual(firstCall);
    await waitFor(() =>
      expect(readPendingWithdrawals('est-1', 'shift-1')).toEqual([]),
    );
  });

  it('conserva el retiro confirmado tras recargar la página si falla la limpieza local', async () => {
    savePendingWithdrawal('est-1', 'shift-1', {
      key: 'key-pending',
      openingVersion: 2,
      amountMinor: 10000,
      withdrawnByName: 'Caja',
    });
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2 })]);
    const removeItem = vi
      .spyOn(Storage.prototype, 'removeItem')
      .mockImplementation(() => {
        throw new Error('almacenamiento bloqueado');
      });
    const first = renderPage();
    await screen.findByText(/Retiro pendiente de confirmar/);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(1));
    await screen.findByText(/no se pudo quitar del almacenamiento local/);
    expect(screen.getByText(/Retiro confirmado/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar retiro' })).toBeNull();
    expect(readPendingWithdrawals('est-1', 'shift-1')).toEqual([]);
    expect(readPendingState('est-1', 'shift-1')?.cleanups).toHaveLength(1);

    first.unmount();
    renderPage();
    await screen.findByText(/no se pudo quitar del almacenamiento local/);
    expect(screen.getByText(/Retiro confirmado/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar retiro' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reintentar limpieza' })).toBeTruthy();
    expect(api.createWithdrawal).toHaveBeenCalledTimes(1);

    removeItem.mockRestore();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar limpieza' }));
    await waitFor(() =>
      expect(readPendingState('est-1', 'shift-1')).toEqual({
        pending: [],
        cleanups: [],
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText(/Retiro confirmado/)).toBeNull(),
    );
    expect(api.createWithdrawal).toHaveBeenCalledTimes(1);
  });

  it('mantiene la recuperación de un retiro pendiente después de cerrar el turno', async () => {
    savePendingWithdrawal('est-1', 'shift-1', {
      key: 'key-pending',
      openingVersion: 2,
      amountMinor: 10000,
      withdrawnByName: 'Caja',
    });
    api.fetchShifts
      .mockResolvedValueOnce([openShift({ id: 'shift-1', openingVersion: 2 })])
      .mockResolvedValue([closedShift({ id: 'shift-1' })]);
    api.createWithdrawal.mockResolvedValue({
      id: 'w-1',
      openingVersion: 2,
      amountMinor: '10000',
      withdrawnAt: '2026-12-05T16:00:00.000Z',
      recordedByUserId: 'user-ana',
      withdrawnByUserId: null,
      withdrawnByName: 'Caja',
    });
    renderPage();
    await screen.findByText(/Retiro pendiente de confirmar/);

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.change(
      within(dialog).getByLabelText('Efectivo contado (pesos)'),
      { target: { value: '0' } },
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Cerrar turno' }),
    );
    await waitFor(() => expect(api.closeShift).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(api.fetchShifts).toHaveBeenCalledTimes(2));
    await screen.findByRole('button', { name: 'Reabrir turno' });

    await screen.findByText(/Retiro pendiente de confirmar/);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await waitFor(() =>
      expect(api.createWithdrawal).toHaveBeenCalledWith(
        'est-1',
        'shift-1',
        {
          openingVersion: 2,
          amountMinor: 10000,
          withdrawnByName: 'Caja',
        },
        'key-pending',
      ),
    );
    await waitFor(() =>
      expect(readPendingWithdrawals('est-1', 'shift-1')).toEqual([]),
    );
  });

  it('mantiene accesibles los pendientes y limpiezas de días anteriores tras remontar con otra fecha', async () => {
    api.fetchShifts.mockResolvedValue([
      openShift({ id: 'shift-1', openingVersion: 2 }),
    ]);
    api.createWithdrawal.mockRejectedValueOnce(new Error('red perdida'));
    const first = renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Retiro (pesos)'), {
      target: { value: '10.000' },
    });
    fireEvent.change(screen.getByLabelText('Quién retira'), {
      target: { value: 'Caja' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar retiro' }));
    await screen.findByText(/Retiro pendiente de confirmar/);
    const firstCall = api.createWithdrawal.mock.calls[0];

    markPendingResolved(
      'est-1',
      'shift-old',
      {
        key: 'key-clean',
        openingVersion: 1,
        amountMinor: 20000,
        withdrawnByName: 'Caja vieja',
      },
      'confirmed',
    );
    first.unmount();

    venue.today = '2027-01-02';
    api.fetchShifts.mockResolvedValue([]);
    renderPage();

    await screen.findByText('Turno shift-1');
    expect(screen.getByText('Turno shift-old')).toBeTruthy();
    expect(screen.getByText(/Retiro pendiente de confirmar/)).toBeTruthy();
    expect(screen.getByText(/Caja vieja/)).toBeTruthy();
    expect(screen.getByText(/Retiro confirmado/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Reintentar retiro' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Reintentar limpieza' }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(2));
    expect(api.createWithdrawal.mock.calls[1]).toEqual(firstCall);
    await waitFor(() =>
      expect(screen.queryByText(/Retiro pendiente de confirmar/)).toBeNull(),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Reintentar limpieza' }),
    );
    await waitFor(() =>
      expect(readPendingState('est-1', 'shift-old')).toEqual({
        pending: [],
        cleanups: [],
      }),
    );
    expect(api.createWithdrawal).toHaveBeenCalledTimes(2);
    await waitFor(() =>
      expect(screen.queryByText(/Retiro confirmado/)).toBeNull(),
    );
  });

  it('oculta un retiro externo ya confirmado si fallan el borrado y el guardado de la resolución', async () => {
    savePendingWithdrawal('est-1', 'shift-old', {
      key: 'key-pending',
      openingVersion: 1,
      amountMinor: 10000,
      withdrawnByName: 'Caja vieja',
    });
    venue.today = '2027-01-02';
    api.fetchShifts.mockResolvedValue([]);
    const removeItem = vi
      .spyOn(Storage.prototype, 'removeItem')
      .mockImplementation(() => {
        throw new Error('borrado bloqueado');
      });
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('escritura bloqueada');
      });
    renderPage();

    await screen.findByText('Turno shift-old');
    const keySpy = vi
      .spyOn(Storage.prototype, 'key')
      .mockImplementation(() => {
        throw new Error('lectura bloqueada');
      });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(1));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Reintentar retiro' })).toBeNull(),
    );
    expect(screen.getByText(/Retiro confirmado/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Reintentar limpieza' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Reintentar lectura de otros turnos' }),
    ).toBeTruthy();

    removeItem.mockRestore();
    setItem.mockRestore();
    fireEvent.click(
      screen.getByRole('button', { name: 'Reintentar limpieza' }),
    );
    await waitFor(() =>
      expect(screen.queryByText('Turno shift-old')).toBeNull(),
    );
    expect(screen.queryByText(/Retiro confirmado/)).toBeNull();
    keySpy.mockRestore();
    await waitFor(() =>
      expect(readPendingState('est-1', 'shift-old')).toEqual({
        pending: [],
        cleanups: [],
      }),
    );
    expect(api.createWithdrawal).toHaveBeenCalledTimes(1);
  });

  it('retira del respaldo la clave confirmada aunque falle la lectura al refrescar', async () => {
    savePendingWithdrawal('est-1', 'shift-old', {
      key: 'key-a',
      openingVersion: 1,
      amountMinor: 10000,
      withdrawnByName: 'Caja A',
    });
    savePendingWithdrawal('est-1', 'shift-old', {
      key: 'key-b',
      openingVersion: 1,
      amountMinor: 20000,
      withdrawnByName: 'Caja B',
    });
    venue.today = '2027-01-02';
    api.fetchShifts.mockResolvedValue([]);
    renderPage();

    await screen.findByText('Turno shift-old');
    expect(
      screen.getAllByRole('button', { name: 'Reintentar retiro' }),
    ).toHaveLength(2);
    const keySpy = vi
      .spyOn(Storage.prototype, 'key')
      .mockImplementation(() => {
        throw new Error('lectura bloqueada');
      });
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Reintentar retiro' })[0],
    );
    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(1));

    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: 'Reintentar retiro' }),
      ).toHaveLength(1),
    );
    expect(screen.queryByText(/Caja A/)).toBeNull();
    expect(screen.getByText(/Caja B/)).toBeTruthy();
    expect(screen.getByText('Retiro pendiente de confirmar:')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Reintentar lectura de otros turnos' }),
    ).toBeTruthy();
    keySpy.mockRestore();
    expect(readPendingWithdrawals('est-1', 'shift-old')).toEqual([
      {
        key: 'key-b',
        openingVersion: 1,
        amountMinor: 20000,
        withdrawnByName: 'Caja B',
      },
    ]);
  });

  it('conserva las recuperaciones conocidas y permite reintentar si falla la lectura', async () => {
    savePendingWithdrawal('est-1', 'shift-old', {
      key: 'key-old',
      openingVersion: 1,
      amountMinor: 10000,
      withdrawnByName: 'Caja vieja',
    });
    venue.today = '2027-01-02';
    api.fetchShifts.mockResolvedValue([]);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const tree = () => (
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ShiftsPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const view = render(tree());
    await screen.findByText('Turno shift-old');
    expect(screen.getByRole('button', { name: 'Reintentar retiro' })).toBeTruthy();

    const keySpy = vi
      .spyOn(Storage.prototype, 'key')
      .mockImplementation(() => {
        throw new Error('lectura bloqueada');
      });
    venue.today = '2027-01-03';
    view.rerender(tree());

    await screen.findByText(/No se pudieron leer los retiros guardados/);
    expect(screen.getByText('Turno shift-old')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar retiro' })).toBeTruthy();

    savePendingWithdrawal('est-1', 'shift-new', {
      key: 'key-new',
      openingVersion: 2,
      amountMinor: 20000,
      withdrawnByName: 'Caja nueva',
    });
    keySpy.mockRestore();
    fireEvent.click(
      screen.getByRole('button', { name: 'Reintentar lectura de otros turnos' }),
    );
    await screen.findByText('Turno shift-new');
    expect(
      screen.queryByText(/No se pudieron leer los retiros guardados/),
    ).toBeNull();
    expect(screen.getByText('Turno shift-old')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Reintentar retiro' })).toHaveLength(2);
  });

  it('no reemplaza las recuperaciones de la sede activa si termina un retiro de otra sede', async () => {
    savePendingWithdrawal('est-1', 'shift-1', {
      key: 'key-a',
      openingVersion: 2,
      amountMinor: 10000,
      withdrawnByName: 'Caja A',
    });
    savePendingWithdrawal('est-2', 'shift-b-old', {
      key: 'key-b',
      openingVersion: 1,
      amountMinor: 20000,
      withdrawnByName: 'Caja B',
    });
    api.fetchShifts.mockImplementation((id: string) =>
      Promise.resolve(
        id === 'est-1' ? [openShift({ id: 'shift-1', openingVersion: 2 })] : [],
      ),
    );
    let release: () => void = () => undefined;
    api.createWithdrawal.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve(makeWithdrawalResponse());
        }),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const tree = () => (
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ShiftsPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const view = render(tree());
    await screen.findByText(/Retiro pendiente de confirmar/);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar retiro' }));
    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(1));

    venue.establishmentId = 'est-2';
    view.rerender(tree());
    await screen.findByText('Turno shift-b-old');
    expect(screen.getByText('Retiro pendiente de confirmar:')).toBeTruthy();

    await act(async () => {
      release();
    });
    await waitFor(() =>
      expect(readPendingWithdrawals('est-1', 'shift-1')).toEqual([]),
    );
    expect(screen.getByText('Turno shift-b-old')).toBeTruthy();
    await screen.findByRole('button', { name: 'Reintentar retiro' });
    expect(readPendingWithdrawals('est-2', 'shift-b-old')).toHaveLength(1);
  });

  it('un éxito tardío del turno anterior no borra el formulario del turno nuevo', async () => {
    api.fetchShifts.mockResolvedValue([
      openShift({
        id: 'shift-1',
        startsAt: '2026-12-05T13:00:00.000Z',
        endsAt: '2026-12-05T14:00:00.000Z',
        openingVersion: 2,
      }),
      openShift({
        id: 'shift-2',
        startsAt: '2026-12-05T15:00:00.000Z',
        endsAt: '2026-12-05T16:00:00.000Z',
        openingVersion: 2,
      }),
    ]);
    let release: () => void = () => undefined;
    api.createWithdrawal.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () =>
            resolve({
              id: 'w-1',
              openingVersion: 2,
              amountMinor: '10000',
              withdrawnAt: '2026-12-05T16:00:00.000Z',
              recordedByUserId: 'user-ana',
              withdrawnByUserId: null,
              withdrawnByName: 'Caja',
            });
        }),
    );
    renderPage();
    await screen.findByLabelText('Turno');
    const shiftSelect = screen.getByLabelText('Turno') as HTMLSelectElement;
    expect(shiftSelect.value).toBe('shift-1');

    fireEvent.change(screen.getByLabelText('Retiro (pesos)'), {
      target: { value: '10.000' },
    });
    fireEvent.change(screen.getByLabelText('Quién retira'), {
      target: { value: 'Caja' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar retiro' }));
    await waitFor(() => expect(api.createWithdrawal).toHaveBeenCalledTimes(1));

    fireEvent.change(shiftSelect, { target: { value: 'shift-2' } });
    const amountInput = (await screen.findByLabelText(
      'Retiro (pesos)',
    )) as HTMLInputElement;
    fireEvent.change(amountInput, { target: { value: '55.000' } });
    fireEvent.change(screen.getByLabelText('Quién retira'), {
      target: { value: 'Otro' },
    });

    await act(async () => {
      release();
    });

    await waitFor(() =>
      expect(readPendingWithdrawals('est-1', 'shift-1')).toEqual([]),
    );
    expect(
      (screen.getByLabelText('Retiro (pesos)') as HTMLInputElement).value,
    ).toBe('55.000');
    expect(
      (screen.getByLabelText('Quién retira') as HTMLInputElement).value,
    ).toBe('Otro');
  });

  it('muestra en el diálogo de cierre los totales capturados al abrirlo', async () => {
    api.fetchShifts.mockResolvedValue([
      openShift({
        openingVersion: 2,
        cashSalesMinor: '50000',
        withdrawalsTotalMinor: '10000',
        expectedCashMinor: '40000',
        profitMinor: '50000',
      }),
    ]);
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    const dialog = screen.getByRole('alertdialog');
    expect(
      within(dialog).getByText(
        /Efectivo esperado:\s*\$ 40\.000\s*·\s*Ganancia:\s*\$ 50\.000/,
      ),
    ).toBeTruthy();

    api.fetchShifts.mockResolvedValue([
      openShift({
        openingVersion: 2,
        cashSalesMinor: '90000',
        withdrawalsTotalMinor: '10000',
        expectedCashMinor: '99000',
        profitMinor: '99000',
      }),
    ]);
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await waitFor(() => expect(api.fetchShifts).toHaveBeenCalledTimes(2));
    await screen.findAllByText('$ 99.000');
    const updatedDialog = screen.getByRole('alertdialog');
    expect(
      within(updatedDialog).getByText(
        /Efectivo esperado:\s*\$ 40\.000\s*·\s*Ganancia:\s*\$ 50\.000/,
      ),
    ).toBeTruthy();
    expect(within(updatedDialog).queryByText(/\$ 99\.000/)).toBeNull();

    fireEvent.change(
      within(updatedDialog).getByLabelText('Efectivo contado (pesos)'),
      { target: { value: '40.000' } },
    );
    fireEvent.click(
      within(updatedDialog).getByRole('button', { name: 'Cerrar turno' }),
    );
    await waitFor(() =>
      expect(api.closeShift).toHaveBeenCalledWith('est-1', 'shift-1', {
        countedCashMinor: 40000,
        openingVersion: 2,
        withdrawalsTotalMinor: '10000',
        cashSalesMinor: '50000',
      }),
    );
  });

  it('oculta el registro de retiros al personal sin establishment:update', async () => {
    perms.manageCash = false;
    api.fetchShifts.mockResolvedValue([openShift()]);
    renderPage();
    await screen.findByText('Sin cierre');

    expect(screen.queryByLabelText('Retiro (pesos)')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Registrar retiro' })).toBeNull();
  });

  it('muestra la caja en vivo y el retiro tras reabrir el turno', async () => {
    api.fetchShifts.mockResolvedValue([
      openShift({
        openingVersion: 2,
        closes: [
          closeSnapshot({
            reopenedAt: '2026-12-05T23:30:00.000Z',
            reopenedByUserId: 'user-ana',
          }),
        ],
      }),
    ]);
    renderPage();
    await screen.findByRole('button', { name: 'Cerrar turno' });

    expect(screen.getByLabelText('Retiro (pesos)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Registrar retiro' })).toBeTruthy();
    expect(screen.getByText(/Este turno sigue abierto/)).toBeTruthy();
  });

  it('lista el histórico de cierres con su estado', async () => {
    api.fetchShifts.mockResolvedValue([
      closedShift(),
      closedShift(makeClosedShift2()),
    ]);
    renderPage();

    expect(await screen.findByText('2026-12-04')).toBeTruthy();
    const historico = screen.getByRole('region', {
      name: /Histórico de cierres/,
    });
    expect(within(historico).getByText('2026-12-04')).toBeTruthy();
    expect(within(historico).getByText('Reabierto')).toBeTruthy();
  });

  it('filtra la agenda por intervalo horario', async () => {
    renderPage();
    await screen.findByText('Leo', { selector: 'td' });

    fireEvent.change(screen.getByLabelText('Desde (hora de la sede)'), makeDesdeInput());
    fireEvent.change(screen.getByLabelText('Hasta (hora de la sede)'), makeHastaInput());

    const agendaTable = screen.getByRole('table', {
      name: /Reservas del día dentro del intervalo/,
    });
    expect(within(agendaTable).queryByText('Leo')).toBeNull();
    expect(within(agendaTable).getByText('Mara')).toBeTruthy();
  });

  it('explica los permisos que faltan para operar', async () => {
    perms.open = false;
    perms.close = false;
    perms.reopen = false;
    perms.reassign = false;
    renderPage();
    await screen.findByText('Sin cierre');

    expect(screen.queryByRole('button', { name: 'Abrir turno' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cerrar turno' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reabrir turno' })).toBeNull();
    expect(screen.getByText(/requiere el permiso/)).toBeTruthy();
    expect(screen.getByText(/Cerrar requiere shift:close/)).toBeTruthy();
  });

  it('no consulta turnos sin shift:read', async () => {
    perms.read = false;
    renderPage();

    expect(screen.getByRole('alert').textContent).toContain(
      'no tiene permiso para ver los turnos',
    );
    expect(api.fetchShifts).not.toHaveBeenCalled();
  });
});

describe('propagación de moneda USD en caja', () => {
  it('USD: abre el turno con la caja inicial en pesos', async () => {
    venue.currency = usdShiftCase.currency;
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Inicio (hora de la sede)'), makeInicioInput());
    fireEvent.change(screen.getByLabelText('Fin (hora de la sede)'), makeFinInput2());
    fireEvent.change(screen.getByLabelText('Responsable'), makeResponsableInput());
    fireEvent.change(screen.getByLabelText('Caja inicial (pesos)'), makeCajaInicialInput());
    fireEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));

    await waitFor(() =>
      expect(api.openShift).toHaveBeenCalledWith('est-1', {
        date: '2026-12-05',
        startTime: '20:00',
        endTime: '23:00',
        responsibleUserId: 'user-leo',
        openingCashMinor: usdShiftCase.openingMinor,
      }),
    );
  });
  it('USD: registra un retiro con versión y clave persistida', async () => {
    venue.currency = usdShiftCase.currency;
    api.fetchShifts.mockResolvedValue([openShift({ openingVersion: 2, openingCashMinor: usdShiftCase.displayMinor })]);
    renderPage();
    await screen.findByText('Sin cierre');
    expect(screen.getAllByText(usdShiftCase.display).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText('Retiro (pesos)'), makeRetiroInput());
    fireEvent.change(screen.getByLabelText('Quién retira'), makeQuienRetiraInput());
    fireEvent.click(screen.getByRole('button', { name: 'Registrar retiro' }));

    await waitFor(() =>
      expect(api.createWithdrawal).toHaveBeenCalledWith(
        'est-1',
        'shift-1',
        { openingVersion: 2, amountMinor: usdShiftCase.withdrawalMinor, withdrawnByName: 'Caja' },
        expect.any(String),
      ),
    );
    expect(String(api.createWithdrawal.mock.calls[0][3]).length).toBeGreaterThan(0);
  });
  it('USD: cierra el turno tras confirmar con la versión y totales observados', async () => {
    venue.currency = usdShiftCase.currency;
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText('Efectivo contado (pesos)'), makeEfectivoContadoInput());
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }));

    await waitFor(() =>
      expect(api.closeShift).toHaveBeenCalledWith('est-1', 'shift-1', {
        countedCashMinor: usdShiftCase.countMinor,
        openingVersion: 1,
        withdrawalsTotalMinor: '0',
        cashSalesMinor: '0',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

});
