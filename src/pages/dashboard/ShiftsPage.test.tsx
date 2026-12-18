/** @vitest-environment jsdom */
import { focusManager, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shiftKeys, type Shift, type ShiftClose } from '../../api/shifts';
import { ApiError } from '../../api/client';
import type { Agenda, EstablishmentMembership } from '../../api/venue';

const api = vi.hoisted(() => ({
  fetchShifts: vi.fn(),
  openShift: vi.fn(),
  closeShift: vi.fn(),
  reopenShift: vi.fn(),
  reassign: vi.fn(),
  createWithdrawal: vi.fn(),
  fetchAgenda: vi.fn(),
}));

vi.mock('../../api/shifts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/shifts')>();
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

vi.mock('../../api/venue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/venue')>();
  return { ...actual, fetchAgenda: api.fetchAgenda };
});

const perms = vi.hoisted(() => ({
  read: true,
  open: true,
  close: true,
  reopen: true,
  reassign: true,
  agenda: true,
}));

vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) => {
      if (code === 'shift:read') return perms.read;
      if (code === 'shift:open') return perms.open;
      if (code === 'shift:close') return perms.close;
      if (code === 'shift:reopen') return perms.reopen;
      if (code === 'shift:reassign') return perms.reassign;
      return perms.agenda;
    },
    snapshot: { isPlatformAdmin: false },
  }),
}));

const venue = vi.hoisted(() => ({
  establishmentId: 'est-1' as string | null,
  today: '2026-12-05' as string | null,
  timeZone: 'America/Bogota' as string | null,
  memberships: [] as EstablishmentMembership[],
}));

vi.mock('../../dashboard/useVenueData', () => ({
  useVenueData: () => ({
    establishmentId: venue.establishmentId,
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

vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({ ...venue, venues: [] }),
}));

import { ShiftsPage } from './ShiftsPage';
import { ShiftOverviewPage } from './ShiftOverviewPage';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
});

beforeEach(() => {
  perms.read = true;
  perms.open = true;
  perms.close = true;
  perms.reopen = true;
  perms.reassign = true;
  perms.agenda = true;
  venue.establishmentId = 'est-1';
  venue.today = '2026-12-05';
  venue.timeZone = 'America/Bogota';
  venue.memberships = [
    membership('user-ana', 'Ana Dueña'),
    membership('user-leo', 'Leo Staff'),
  ];
  api.fetchShifts.mockResolvedValue([openShift(), closedShift()]);
  api.fetchAgenda.mockResolvedValue(agenda());
  api.openShift.mockImplementation((_id: string, input: unknown) =>
    Promise.resolve({ ...openShift(), ...(input as object) }),
  );
  api.closeShift.mockResolvedValue({
    ...closedShift(),
    id: 'shift-1',
  });
  api.reopenShift.mockResolvedValue({ ...openShift(), id: 'shift-2' });
  api.reassign.mockResolvedValue(openShift());
  api.createWithdrawal.mockResolvedValue({
    id: 'w-1',
    amountMinor: '1000000',
    withdrawnAt: '2026-12-05T16:00:00.000Z',
    recordedByUserId: 'user-ana',
    withdrawnByUserId: null,
    withdrawnByName: 'Caja',
  });
});

function membership(userId: string, name: string): EstablishmentMembership {
  return {
    id: `membership-${userId}`,
    userId,
    establishmentId: 'est-1',
    status: 'active',
    user: { email: `${userId}@sede.test`, displayName: name },
    groups: [{ slug: 'staff', name: 'staff' }],
  };
}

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
    totalMinor: '7500000',
    adjustmentsTotalMinor: '-500000',
    currency: 'COP',
    openingCashMinor: '0',
    cashSalesMinor: '5000000',
    withdrawalsTotalMinor: '0',
    refundsTotalMinor: '0',
    shiftTotalMinor: '7500000',
    profitMinor: '7500000',
    expectedCashMinor: '4500000',
    countedCashMinor: '4500000',
    cashDifferenceMinor: '0',
    paymentTotals: [
      { paymentMethod: 'cash', bookingsCount: 2, totalMinor: '5000000' },
      { paymentMethod: 'transfer', bookingsCount: 1, totalMinor: '2500000' },
    ],
    adjustments: [
      { paymentMethod: 'cash', amountMinor: '-500000', reason: 'Devolución' },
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
    openedAt: '2026-12-04T12:00:00.000Z',
    openedByUserId: 'user-dora',
    closedAt: null,
    closedByUserId: null,
    openingCashMinor: '0',
    closes: [],
    ...overrides,
  };
}

function closedShift(overrides: Partial<Shift> = {}): Shift {
  return openShift({
    id: 'shift-2',
    startsAt: '2026-12-05T18:00:00.000Z',
    endsAt: '2026-12-05T22:00:00.000Z',
    status: 'closed',
    responsibleUserId: 'user-leo',
    closedAt: '2026-12-05T23:00:00.000Z',
    closedByUserId: 'user-dora',
    closes: [closeSnapshot()],
    ...overrides,
  });
}

function agenda(): Agenda {
  return {
    date: '2026-12-05',
    timezone: 'America/Bogota',
    currency: 'COP',
    spaces: [
      {
        id: 'space-1',
        name: 'Cancha 1',
        slug: 'cancha-1',
        bookings: [
          {
            id: 'b-1',
            publicCode: 'R-1',
            startsAt: '2026-12-05T15:00:00.000Z',
            endsAt: '2026-12-05T16:00:00.000Z',
            status: 'confirmed',
            totalMinor: '5000000',
            currency: 'COP',
            player: { id: 'p-1', displayName: 'Leo', email: 'leo@test.co' },
            space: { id: 'space-1', name: 'Cancha 1', slug: 'cancha-1' },
          },
          {
            id: 'b-2',
            publicCode: 'R-2',
            startsAt: '2026-12-05T18:00:00.000Z',
            endsAt: '2026-12-05T19:00:00.000Z',
            status: 'cancelled',
            totalMinor: '9000000',
            currency: 'COP',
            player: { id: 'p-2', displayName: 'Mara', email: 'mara@test.co' },
            space: { id: 'space-1', name: 'Cancha 1', slug: 'cancha-1' },
          },
        ],
      },
    ],
    totals: {
      bookings: 2,
      revenueMinor: '5000000',
      byStatus: {
        pending_payment: 0,
        confirmed: 1,
        checked_in: 0,
        completed: 0,
        cancelled: 1,
        expired: 0,
        no_show: 0,
      },
    },
  };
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

  it('no presenta un cierre reabierto como el resumen vigente', async () => {
    api.fetchShifts.mockResolvedValue([openShift({ closes: [closeSnapshot({ reopenedAt: '2026-12-05T23:10:00Z' })] })]);
    renderOverview('/panel/turnos');
    expect(await screen.findByText(/cuando se cierre el turno/)).toBeTruthy();
    expect(screen.queryByText(/Total del cierre/)).toBeNull();
  });

  it('no sustituye un enlace de otra sede por un cierre de la sede actual', async () => {
    renderOverview('/panel/turnos?sede=est-2&turno=shift-2');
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
    const otherVenueKey = shiftKeys.list('est-2', '2026-11-06', '2026-12-05');
    const otherVenueShifts = [closedShift({ id: 'shift-other', establishmentId: 'est-2' })];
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
      const reopened = closedShift({
        status: 'open',
        closedAt: null,
        closedByUserId: null,
        closes: [closeSnapshot({ reopenedAt: '2026-12-05T23:10:00.000Z' })],
      });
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
    renderOverview('/panel/turnos?sede=est-1&turno=shift-2');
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
      closedShift({
        status: 'open',
        closedAt: null,
        closedByUserId: null,
        closes: [closeSnapshot({ reopenedAt: '2026-12-05T23:10:00.000Z' })],
      }),
    ]);

    expect(await screen.findByText(/cuando se cierre el turno/)).toBeTruthy();
    expect(screen.queryByText(/Total del cierre/)).toBeNull();
    focusManager.setFocused(undefined);
  });

  it('oculta el cierre en caché mientras la revalidación está sin conexión', async () => {
    renderOverview('/panel/turnos?sede=est-1&turno=shift-2');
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
    renderOverview('/panel/turnos');
    expect(screen.getByRole('alert').textContent).toContain('No tienes permiso');
    expect(api.fetchShifts).not.toHaveBeenCalled();
  });

  it('distingue la falta de turnos de un error de la API', async () => {
    api.fetchShifts.mockResolvedValue([]);
    renderOverview();
    expect(await screen.findByText(/No hay turnos en los últimos/)).toBeTruthy();
    cleanup();
    api.fetchShifts.mockRejectedValue(new ApiError(403, { status: 403, code: 'FORBIDDEN', message: 'Acceso denegado.' }));
    renderOverview();
    expect((await screen.findByRole('alert')).textContent).toContain('Tu membresía no tiene permiso');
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

  it('cierra el turno tras confirmar y muestra errores de la API', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText('Efectivo contado (pesos)'), {
      target: { value: '45.000' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }));

    await waitFor(() =>
      expect(api.closeShift).toHaveBeenCalledWith('est-1', 'shift-1', {
        countedCashMinor: 4_500_000,
      }),
    );
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('abre un turno con responsable y valida el rango antes de llamar', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Inicio (hora de la sede)'), {
      target: { value: '20:00' },
    });
    fireEvent.change(screen.getByLabelText('Fin (hora de la sede)'), {
      target: { value: '18:00' },
    });
    fireEvent.change(screen.getByLabelText('Responsable'), {
      target: { value: 'user-leo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));

    expect(screen.getByRole('alert').textContent).toContain('posterior');
    expect(api.openShift).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Inicio (hora de la sede)'), {
      target: { value: '20:00' },
    });
    fireEvent.change(screen.getByLabelText('Fin (hora de la sede)'), {
      target: { value: '23:00' },
    });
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

    fireEvent.change(screen.getByLabelText('Inicio (hora de la sede)'), {
      target: { value: '20:00' },
    });
    fireEvent.change(screen.getByLabelText('Fin (hora de la sede)'), {
      target: { value: '23:00' },
    });
    fireEvent.change(screen.getByLabelText('Responsable'), {
      target: { value: 'user-leo' },
    });
    fireEvent.change(screen.getByLabelText('Caja inicial (pesos)'), {
      target: { value: '50.000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));

    await waitFor(() =>
      expect(api.openShift).toHaveBeenCalledWith('est-1', {
        date: '2026-12-05',
        startTime: '20:00',
        endTime: '23:00',
        responsibleUserId: 'user-leo',
        openingCashMinor: 5_000_000,
      }),
    );
  });

  it('muestra el 409 de la API cuando el turno se solapa con otro abierto', async () => {
    api.openShift.mockRejectedValue(
      new ApiError(409, {
        status: 409,
        code: 'SHIFT_OVERLAP',
        message: 'El turno se solapa con otro turno abierto de la sede o del responsable.',
      }),
    );
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.change(screen.getByLabelText('Inicio (hora de la sede)'), {
      target: { value: '20:00' },
    });
    fireEvent.change(screen.getByLabelText('Fin (hora de la sede)'), {
      target: { value: '23:00' },
    });
    fireEvent.change(screen.getByLabelText('Responsable'), {
      target: { value: 'user-leo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));

    await waitFor(() => expect(api.openShift).toHaveBeenCalled());
    expect((await screen.findByRole('alert')).textContent).toContain('se solapa');
  });

  it('reabre un turno cerrado con confirmación', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    fireEvent.click(screen.getByRole('button', { name: 'Reabrir turno' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Reabrir turno',
      }),
    );

    await waitFor(() =>
      expect(api.reopenShift).toHaveBeenCalledWith('est-1', 'shift-2'),
    );
  });

  it('reasigna el responsable de un turno abierto', async () => {
    renderPage();
    await screen.findByText('Sin cierre');

    const row = shiftRow('Sin cierre');
    fireEvent.change(within(row).getByRole('combobox'), {
      target: { value: 'user-leo' },
    });

    await waitFor(() =>
      expect(api.reassign).toHaveBeenCalledWith('est-1', 'shift-1', 'user-leo'),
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

  it('registra un retiro de caja en el turno abierto', async () => {
    api.fetchShifts.mockResolvedValue([openShift()]);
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
      expect(api.createWithdrawal).toHaveBeenCalledWith('est-1', 'shift-1', {
        amountMinor: 1_000_000,
        withdrawnByName: 'Caja',
      }),
    );
  });

  it('lista el histórico de cierres con su estado', async () => {
    api.fetchShifts.mockResolvedValue([
      closedShift(),
      closedShift({
        id: 'shift-3',
        date: '2026-12-04',
        closes: [
          closeSnapshot({
            id: 'close-2',
            closedAt: '2026-12-04T23:00:00.000Z',
            reopenedAt: '2026-12-05T10:00:00.000Z',
          }),
        ],
      }),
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

    fireEvent.change(screen.getByLabelText('Desde (hora de la sede)'), {
      target: { value: '12:00' },
    });
    fireEvent.change(screen.getByLabelText('Hasta (hora de la sede)'), {
      target: { value: '14:00' },
    });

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
