/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking, EstablishmentCustomer, PaymentMethod } from '../../api/venue';

const api = vi.hoisted(() => ({
  createTenantBooking: vi.fn(),
  updateBookingStatus: vi.fn(),
  fetchSpaceAvailability: vi.fn(),
  fetchEstablishmentBookings: vi.fn(),
  createCreditFromBooking: vi.fn(),
  permissions: { creditManage: true },
  data: {} as Record<string, unknown>,
}));

/**
 * `true` en la prueba que ejercita el POST real sobre el adaptador diferido: ahí
 * lo que se verifica es el cuerpo que arma el cliente HTTP, no el doble.
 */
const realCalls = vi.hoisted(() => ({ createTenantBooking: false }));

vi.mock('../../api/venue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/venue')>();
  return {
    ...actual,
    createTenantBooking: (
      establishmentId: string,
      input: Parameters<typeof actual.createTenantBooking>[1],
      idempotencyKey: string,
    ) =>
      realCalls.createTenantBooking
        ? actual.createTenantBooking(establishmentId, input, idempotencyKey)
        : api.createTenantBooking(establishmentId, input, idempotencyKey),
    updateBookingStatus: api.updateBookingStatus,
  };
});

vi.mock('../../api/bookings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/bookings')>();
  return { ...actual, fetchEstablishmentBookings: api.fetchEstablishmentBookings };
});

vi.mock('../../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/establishments')>();
  return { ...actual, fetchSpaceAvailability: api.fetchSpaceAvailability };
});

vi.mock('../../api/credits', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/credits')>();
  return { ...actual, createCreditFromBooking: api.createCreditFromBooking };
});

vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'credit:manage' ? api.permissions.creditManage : true,
  }),
}));

vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({ venues: [], establishmentId: 'est-1' }),
}));

vi.mock('../../dashboard/useVenueData', () => ({
  useVenueData: () => api.data,
}));

const resolve = vi.hoisted(() => ({ resolveEstablishmentBooking: vi.fn() }));

vi.mock('../../api/resolveBooking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/resolveBooking')>();
  return {
    ...actual,
    resolveEstablishmentBooking: resolve.resolveEstablishmentBooking,
  };
});

import { ToastProvider } from '../../components/ToastProvider';
import { ApiError, login, logout } from '../../api/client';
import { establishmentKeys } from '../../api/establishments';
import { installTransport } from '../../api/testTransport';
import { PREVIEW_USER } from '../../auth/routePreview';
import { ReservationsPage } from './ReservationsPage';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function booking(
  index: number,
  status: Booking['status'],
  paymentMethod: PaymentMethod = 'cash',
  playerId = 'player-1',
): Booking {
  const day = String(5 + (index % 2)).padStart(2, '0');
  const hour = String(10 + index).padStart(2, '0');
  return {
    id: `bk-${index}`,
    publicCode: `R-${index}`,
    establishmentId: 'est-1',
    spaceId: 'c1',
    playerId,
    createdByUserId: 'user-1',
    startsAt: `2026-12-${day}T${hour}:00:00.000Z`,
    endsAt: `2026-12-${day}T${hour}:30:00.000Z`,
    status,
    paymentMethod,
    totalMinor: '4500000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
  };
}

const bookings: Booking[] = [
  ...Array.from({ length: 8 }, (_, index) =>
    booking(index + 1, index === 0 ? 'pending_payment' : 'confirmed', 'cash', index === 0 ? 'player-2' : 'player-1'),
  ),
  booking(9, 'completed', 'card'),
  booking(10, 'no_show', 'transfer'),
  booking(11, 'cancelled'),
];

const customers: EstablishmentCustomer[] = [
  {
    id: 'player-1',
    displayName: 'Ana Pérez',
    email: 'ana@mock.test',
    phone: '+57 300 123 4567',
    bookingsCount: 3,
    lastBookingAt: '2026-12-05T12:00:00.000Z',
  },
];

const slots = [
  {
    startsAt: '2026-12-05T15:00:00.000Z',
    endsAt: '2026-12-05T16:00:00.000Z',
    priceMinor: '4500000',
    currency: 'COP',
    available: true,
  },
  {
    startsAt: '2026-12-05T16:00:00.000Z',
    endsAt: '2026-12-05T17:00:00.000Z',
    priceMinor: '4500000',
    currency: 'COP',
    available: true,
  },
  {
    startsAt: '2026-12-05T17:00:00.000Z',
    endsAt: '2026-12-05T18:00:00.000Z',
    priceMinor: '4500000',
    currency: 'COP',
    available: false,
  },
];

const readyQuery = <T,>(data: T) => ({
  data,
  isPending: false,
  isError: false,
  isSuccess: true,
  error: null,
});

function baseData(overrides: Record<string, unknown> = {}) {
  return {
    establishmentId: 'est-1',
    today: '2026-12-05',
    timeZone: 'America/Bogota',
    currency: 'COP',
    venues: [{ id: 'est-1', name: 'Sede Norte' }],
    venue: { id: 'est-1', name: 'Sede Norte' },
    courts: [
      {
        id: 'c1',
        establishmentId: 'est-1',
        name: 'Cancha Norte',
        status: 'active',
        image: 'cancha.jpg',
        sport: 'padel',
      },
    ],
    courtsStatus: 'ready',
    courtCount: 1,
    bookings: readyQuery(bookings),
    customers: readyQuery(customers),
    memberships: readyQuery([]),
    pendingEstablishments: false,
    ...overrides,
  };
}

function renderPage(path = '/panel/est-1/reservas') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <ReservationsPage />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree());
  return {
    client,
    // Vuelve a pintar con la sesión vigente mientras una operación sigue en
    // vuelo.
    rerender: () => view.rerender(tree()),
  };
}

function courtSelect() {
  return screen.getAllByRole('combobox')[0];
}

function customerSelect() {
  return screen.getAllByRole('combobox')[1];
}

function pickSlot(index = 0) {
  const container = document.querySelector('.dash-slots') as HTMLElement;
  fireEvent.click(within(container).getAllByRole('button')[index]);
}

async function waitForSlots() {
  await waitFor(() => {
    const container = document.querySelector('.dash-slots');
    // La grilla completa se pinta: las franjas ocupadas siguen visibles.
    expect(within(container as HTMLElement).getAllByRole('button')).toHaveLength(3);
  });
}

describe('ReservationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_PAYMENT_FLOW_MOCK', '0');
    realCalls.createTenantBooking = false;
    api.data = baseData();
    api.fetchEstablishmentBookings.mockImplementation(
      (_id: string, query: { cursor?: string; playerId?: string } = {}) => {
        if (query.playerId) {
          return Promise.resolve({ items: [], nextCursor: null, hasMore: false });
        }
        if (query.cursor) {
          return Promise.resolve({
            items: bookings.slice(8),
            nextCursor: null,
            hasMore: false,
          });
        }
        return Promise.resolve({
          items: bookings.slice(0, 8),
          nextCursor: 'page-2',
          hasMore: true,
        });
      },
    );
    api.fetchSpaceAvailability.mockResolvedValue({
      date: '2026-12-05',
      timezone: 'America/Bogota',
      currency: 'COP',
      spaceId: 'c1',
      slots,
    });
    api.createTenantBooking.mockImplementation(
      (_id: string, input: Record<string, unknown>) =>
        Promise.resolve({
          ...booking(99, input.paymentMethod === 'card' ? 'pending_payment' : 'confirmed', input.paymentMethod as PaymentMethod),
          spaceId: input.spaceId as string,
          playerId: input.playerId as string,
          startsAt: input.startsAt as string,
          endsAt: input.endsAt as string,
        }),
    );
    api.updateBookingStatus.mockImplementation(
      (_id: string, bookingId: string, status: Booking['status']) =>
        Promise.resolve({
          ...bookings.find((item) => item.id === bookingId)!,
          status,
        }),
    );
  });

  it('pagina las reservas agendadas y omite las canceladas', async () => {
    renderPage();

    expect(await screen.findByText('Mostrando 1–8+')).toBeTruthy();
    expect(screen.getByText('Página 1')).toBeTruthy();
    expect(screen.queryByText('R-11')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));

    expect(await screen.findByText('Mostrando 9–10')).toBeTruthy();
    expect(screen.getByText('Página 2')).toBeTruthy();
    const pageList = document.querySelector('.dash-bookings-page') as HTMLElement;
    expect(within(pageList).getAllByRole('button')).toHaveLength(2);
    expect(within(pageList).getByText('R-9')).toBeTruthy();
    expect(within(pageList).getByText('R-10')).toBeTruthy();
    expect(within(pageList).queryByText('R-11')).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('abre el detalle y cambia el estado de una reserva pendiente', async () => {
    renderPage();

    fireEvent.click((await screen.findByText('R-1')).closest('button')!);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Cancha Norte' })).toBeTruthy();
    expect(within(dialog).getByText('Pendiente de pago')).toBeTruthy();
    expect(within(dialog).getByText('$ 45.000')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmada' }));

    await waitFor(() =>
      expect(api.updateBookingStatus).toHaveBeenCalledWith('est-1', 'bk-1', 'confirmed'),
    );
    expect(await screen.findByText('La reserva R-1 cambió de estado.')).toBeTruthy();
    expect(within(screen.getByRole('dialog')).getByText('Confirmada')).toBeTruthy();
  });

  it('abre la cuenta por cobrar desde una reserva confirmada', async () => {
    api.createCreditFromBooking.mockResolvedValue({
      id: 'cr-1',
      balanceMinor: '4500000',
    });

    renderPage();
    fireEvent.click((await screen.findByText('R-2')).closest('button')!);

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Abrir cuenta por cobrar' }),
    );

    await waitFor(() =>
      expect(api.createCreditFromBooking).toHaveBeenCalledWith(
        'est-1',
        'bk-2',
        expect.any(String),
      ),
    );
    expect(await screen.findByText(/Ya está en Cartera/)).toBeTruthy();
  });

  it('explica que una reserva cobrada con tarjeta no deja saldo que acreditar', async () => {
    api.createCreditFromBooking.mockRejectedValue(
      new ApiError(409, {
        status: 409,
        code: 'BOOKING_NOT_CREDITABLE',
        message: 'La reserva ya está cobrada con tarjeta; no deja saldo pendiente.',
        details: { reason: 'CARD_PAYMENT_ALREADY_PAID' },
      }),
    );

    renderPage();
    fireEvent.click((await screen.findByText('R-2')).closest('button')!);

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Abrir cuenta por cobrar' }),
    );

    expect(
      await screen.findByText(/no hace falta abrir un crédito/),
    ).toBeTruthy();
  });

  it('no ofrece crédito para una reserva pendiente de pago', async () => {
    renderPage();
    fireEvent.click((await screen.findByText('R-1')).closest('button')!);

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).queryByRole('button', { name: 'Abrir cuenta por cobrar' }),
    ).toBeNull();
    expect(
      within(dialog).getByText(/Solo una reserva confirmada/),
    ).toBeTruthy();
  });

  it('crea una reserva en efectivo con cancha, cliente y franja libre', async () => {
    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitFor(() => expect(api.fetchSpaceAvailability).toHaveBeenCalled());
    await waitForSlots();

    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    pickSlot();
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() => expect(api.createTenantBooking).toHaveBeenCalledTimes(1));

    const [establishmentId, input] = api.createTenantBooking.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(establishmentId).toBe('est-1');
    expect(input).toMatchObject({
      spaceId: 'c1',
      playerId: 'player-1',
      paymentMethod: 'cash',
      startsAt: '2026-12-05T15:00:00.000Z',
      endsAt: '2026-12-05T16:00:00.000Z',
    });
    expect(await screen.findByText('La reserva fue agendada correctamente.')).toBeTruthy();
  });

  it('explica cómo salir de un total cero rechazado con tarjeta', async () => {
    api.createTenantBooking.mockRejectedValue(
      new ApiError(422, {
        status: 422,
        code: 'CARD_PAYMENT_TOTAL_REQUIRED',
        message: 'El total a cobrar con tarjeta debe ser mayor que cero.',
      }),
    );
    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitForSlots();
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    fireEvent.click(screen.getByRole('radio', { name: /Tarjeta/ }));
    pickSlot();
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    // El 422 no se queda en el texto del servidor: dice qué hacer para cobrar.
    expect(
      await screen.findByText(/quita el código de descuento o cobra en efectivo/),
    ).toBeTruthy();
  });

  it('envía el código de descuento cuando hay una sola franja', async () => {
    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitForSlots();
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    fireEvent.change(screen.getByLabelText(/Código de descuento/), {
      target: { value: ' VERANO10 ' },
    });
    pickSlot();
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() => expect(api.createTenantBooking).toHaveBeenCalledTimes(1));
    const [, input] = api.createTenantBooking.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(input.discountCode).toBe('VERANO10');
    await waitFor(() =>
      expect(
        (screen.getByLabelText(/Código de descuento/) as HTMLInputElement).value,
      ).toBe(''),
    );
  });

  it('crea UNA sola reserva de 15–17 cuando las franjas son consecutivas', async () => {
    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitForSlots();
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    pickSlot(0);
    pickSlot(1);

    // La duración y el importe se ven antes de guardar (hora local de la sede).
    await waitFor(() => {
      const summary = document.querySelector('.dash-range') as HTMLElement;
      expect(summary).toBeTruthy();
      expect(summary.textContent).toContain('10:00');
      expect(summary.textContent).toContain('12:00');
      expect(summary.textContent).toContain('2 h');
      expect(summary.textContent).toContain('$ 90.000');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() => expect(api.createTenantBooking).toHaveBeenCalledTimes(1));
    const [, input] = api.createTenantBooking.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(input).toMatchObject({
      spaceId: 'c1',
      playerId: 'player-1',
      paymentMethod: 'cash',
      startsAt: '2026-12-05T15:00:00.000Z',
      endsAt: '2026-12-05T17:00:00.000Z',
    });
  });

  it('un rango consecutivo acepta el código de descuento en la misma reserva', async () => {
    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitForSlots();
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    fireEvent.change(screen.getByLabelText(/Código de descuento/), {
      target: { value: 'VERANO10' },
    });
    pickSlot(0);
    pickSlot(1);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() => expect(api.createTenantBooking).toHaveBeenCalledTimes(1));
    const [, input] = api.createTenantBooking.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(input).toMatchObject({
      startsAt: '2026-12-05T15:00:00.000Z',
      endsAt: '2026-12-05T17:00:00.000Z',
      discountCode: 'VERANO10',
    });
  });

  it('con franjas no consecutivas mantiene una reserva por franja', async () => {
    // Grilla 15–16, 16–17 (ocupada), 17–18: elegir 15 y 17 deja hueco.
    api.fetchSpaceAvailability.mockResolvedValue({
      date: '2026-12-05',
      timezone: 'America/Bogota',
      currency: 'COP',
      spaceId: 'c1',
      slots: [slots[0], { ...slots[1], available: false }, { ...slots[2], available: true }],
    });

    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitForSlots();
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    pickSlot(0);
    pickSlot(2);

    await waitFor(() => {
      const summary = document.querySelector('.dash-range.is-split') as HTMLElement;
      expect(summary).toBeTruthy();
      expect(summary.textContent).toContain('se crearán 2 reservas');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() => expect(api.createTenantBooking).toHaveBeenCalledTimes(2));
    const ranges = api.createTenantBooking.mock.calls.map(
      (call) => call[1] as Record<string, unknown>,
    );
    expect(ranges.map((input) => [input.startsAt, input.endsAt])).toEqual([
      ['2026-12-05T15:00:00.000Z', '2026-12-05T16:00:00.000Z'],
      ['2026-12-05T17:00:00.000Z', '2026-12-05T18:00:00.000Z'],
    ]);
  });

  it('no encadena la segunda reserva si la sesión cambió con la primera en vuelo', async () => {
    api.fetchSpaceAvailability.mockResolvedValue({
      date: '2026-12-05',
      timezone: 'America/Bogota',
      currency: 'COP',
      spaceId: 'c1',
      slots: [slots[0], { ...slots[1], available: false }, { ...slots[2], available: true }],
    });
    let finishFirst!: (value: Booking) => void;
    api.createTenantBooking.mockImplementationOnce(
      () =>
        new Promise<Booking>((resolveFirst) => {
          finishFirst = resolveFirst;
        }),
    );

    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitForSlots();
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    pickSlot(0);
    pickSlot(2);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() => expect(api.createTenantBooking).toHaveBeenCalledTimes(1));

    const transport = installTransport(({ url }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: {
            user: { ...PREVIEW_USER, id: 'second-user' },
            accessToken: 'tok',
          },
        };
      }
      if (url === '/auth/logout') return { status: 204 };
      throw new Error(`Solicitud inesperada: ${url}`);
    });
    try {
      // Otra cuenta entra con la primera reserva todavía en vuelo: su
      // respuesta no se da por buena y la segunda franja no se escribe.
      await logout();
      await login('second@example.test', 'password');
      finishFirst(booking(99, 'confirmed'));

      await waitFor(() =>
        expect(
          screen.getAllByText(/Tu sesión expiró/).length,
        ).toBeGreaterThan(0),
      );
      expect(api.createTenantBooking).toHaveBeenCalledTimes(1);
    } finally {
      await logout();
      transport.restore();
    }
  });

  it('con un hueco el código de descuento sigue exigiendo una sola reserva', async () => {
    api.fetchSpaceAvailability.mockResolvedValue({
      date: '2026-12-05',
      timezone: 'America/Bogota',
      currency: 'COP',
      spaceId: 'c1',
      slots: [slots[0], { ...slots[1], available: false }, { ...slots[2], available: true }],
    });

    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitForSlots();
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    fireEvent.change(screen.getByLabelText(/Código de descuento/), {
      target: { value: 'VERANO10' },
    });
    pickSlot(0);
    pickSlot(2);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    expect(
      await screen.findByText(
        'El código se consume una sola vez: selecciona franjas consecutivas.',
      ),
    ).toBeTruthy();
    expect(api.createTenantBooking).not.toHaveBeenCalled();
  });

  it('conserva el formulario y ofrece alternativas cuando el servidor responde 409', async () => {
    api.createTenantBooking.mockRejectedValue(
      new ApiError(409, {
        status: 409,
        code: 'SLOT_TAKEN',
        message: 'La franja ya no está disponible.',
        details: {
          spaceId: 'c1',
          alternatives: [
            {
              startsAt: '2026-12-05T16:00:00.000Z',
              endsAt: '2026-12-05T17:00:00.000Z',
              priceMinor: '4500000',
              currency: 'COP',
            },
          ],
        },
      }),
    );

    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitForSlots();
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    fireEvent.change(screen.getByLabelText(/Código de descuento/), {
      target: { value: 'VERANO10' },
    });
    fireEvent.click(screen.getByRole('radio', { name: /Tarjeta/ }));
    pickSlot(0);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() => {
      const conflict = document.querySelector('.dash-range.is-conflict') as HTMLElement;
      expect(conflict).toBeTruthy();
      expect(conflict.textContent).toContain('Tu formulario sigue igual');
    });

    // Ni la cancha, ni la fecha, ni el jugador, ni el pago, ni el código se
    // pierden: el dueño solo ajusta el horario.
    expect((courtSelect() as HTMLSelectElement).value).toBe('c1');
    expect((customerSelect() as HTMLSelectElement).value).toBe('player-1');
    expect(
      (screen.getByLabelText(/Código de descuento/) as HTMLInputElement).value,
    ).toBe('VERANO10');
    expect(
      screen.getByRole('radio', { name: /Tarjeta/ }).getAttribute('aria-checked'),
    ).toBe('true');

    // La alternativa del servidor se puede adoptar sin reescribir nada.
    const conflict = screen.getByRole('alert');
    fireEvent.click(within(conflict).getByRole('button', { name: /11:00/ }));

    await waitFor(() => {
      const summary = document.querySelector('.dash-range') as HTMLElement;
      expect(summary.textContent).toContain('11:00');
      expect(summary.textContent).toContain('1 h');
      expect(summary.textContent).toContain('$ 45.000');
    });
    const container = document.querySelector('.dash-slots') as HTMLElement;
    const pressed = within(container)
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-pressed'));
    expect(pressed.filter((value) => value === 'true')).toHaveLength(1);
  });

  it('tras un 409 elige otra hora y reintenta con el cliente, el código y el pago intactos', async () => {
    api.createTenantBooking.mockRejectedValueOnce(
      new ApiError(409, {
        status: 409,
        code: 'SLOT_TAKEN',
        message: 'La franja ya no está disponible.',
        details: {
          spaceId: 'c1',
          alternatives: [
            {
              startsAt: '2026-12-05T17:00:00.000Z',
              endsAt: '2026-12-05T18:00:00.000Z',
              priceMinor: '4500000',
              currency: 'COP',
            },
          ],
        },
      }),
    );

    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitForSlots();
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    fireEvent.change(screen.getByLabelText(/Código de descuento/), {
      target: { value: 'VERANO10' },
    });
    fireEvent.click(screen.getByRole('radio', { name: /Tarjeta/ }));
    pickSlot(0);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() =>
      expect(document.querySelector('.dash-range.is-conflict')).toBeTruthy(),
    );

    // El dueño suelta la franja que se ocupó y elige otra hora en la grilla.
    pickSlot(0);
    pickSlot(1);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() => expect(api.createTenantBooking).toHaveBeenCalledTimes(2));
    // El reintento conserva cliente, código y método: solo cambió el horario.
    expect(api.createTenantBooking).toHaveBeenLastCalledWith(
      'est-1',
      expect.objectContaining({
        spaceId: 'c1',
        playerId: 'player-1',
        paymentMethod: 'card',
        discountCode: 'VERANO10',
        startsAt: '2026-12-05T16:00:00.000Z',
        endsAt: '2026-12-05T17:00:00.000Z',
      }),
      expect.any(String),
    );
    expect(document.querySelector('.dash-range.is-conflict')).toBeNull();
  });

  it('con el cliente HTTP real el segundo POST tras el 409 viaja con cliente, código, pago y hora nueva', async () => {
    realCalls.createTenantBooking = true;
    const posted: Array<Record<string, unknown>> = [];
    const transport = installTransport((request) => {
      const url = request.url ?? '';
      if (url !== '/establishments/est-1/bookings') {
        throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
      }
      const body = (
        typeof request.data === 'string' ? JSON.parse(request.data) : request.data
      ) as Record<string, unknown>;
      posted.push(body);
      if (posted.length === 1) {
        // El cruce lo detecta el servidor: 409 con las franjas que sí quedan.
        return {
          status: 409,
          data: {
            status: 409,
            code: 'SLOT_TAKEN',
            message: 'La franja ya no está disponible.',
            details: {
              spaceId: 'c1',
              alternatives: [
                {
                  startsAt: '2026-12-05T16:00:00.000Z',
                  endsAt: '2026-12-05T17:00:00.000Z',
                  priceMinor: '4500000',
                  currency: 'COP',
                },
              ],
            },
          },
        };
      }
      return {
        status: 201,
        data: {
          ...booking(99, 'pending_payment', 'card'),
          spaceId: body.spaceId,
          playerId: body.playerId,
          startsAt: body.startsAt,
          endsAt: body.endsAt,
        },
      };
    });

    try {
      renderPage();

      fireEvent.change(courtSelect(), { target: { value: 'c1' } });
      await waitForSlots();
      fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
      fireEvent.change(screen.getByLabelText(/Código de descuento/), {
        target: { value: 'VERANO10' },
      });
      fireEvent.click(screen.getByRole('radio', { name: /Tarjeta/ }));
      pickSlot(0);
      fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

      // El 409 real llega con su detalle: la página lo convierte en la
      // alternativa que el dueño puede adoptar sin reescribir el formulario.
      const conflict = await waitFor(() => {
        const alert = document.querySelector(
          '.dash-range.is-conflict',
        ) as HTMLElement;
        expect(alert).toBeTruthy();
        expect(alert.textContent).toContain('Tu formulario sigue igual');
        return alert;
      });
      fireEvent.click(within(conflict).getByRole('button', { name: /11:00/ }));

      await waitFor(() => {
        const summary = document.querySelector('.dash-range') as HTMLElement;
        expect(summary.textContent).toContain('11:00');
      });

      fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

      await waitFor(() => expect(posted).toHaveLength(2));
      // Primer POST: la franja que el servidor rechazó.
      expect(posted[0]).toEqual({
        spaceId: 'c1',
        playerId: 'player-1',
        paymentMethod: 'card',
        startsAt: '2026-12-05T15:00:00.000Z',
        endsAt: '2026-12-05T16:00:00.000Z',
        discountCode: 'VERANO10',
      });
      // Segundo POST con el cliente real: conserva cliente, código y pago y
      // solo cambia la franja por la alternativa adoptada.
      expect(posted[1]).toEqual({
        spaceId: 'c1',
        playerId: 'player-1',
        paymentMethod: 'card',
        startsAt: '2026-12-05T16:00:00.000Z',
        endsAt: '2026-12-05T17:00:00.000Z',
        discountCode: 'VERANO10',
      });
      expect(
        transport.requests.map((request) => (request.method ?? '').toLowerCase()),
      ).toEqual(['post', 'post']);
    } finally {
      realCalls.createTenantBooking = false;
      transport.restore();
    }
  });

  it('permite deseleccionar una franja que otra reserva ocupó después', async () => {
    const { client } = renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitForSlots();

    const container = document.querySelector('.dash-slots') as HTMLElement;
    const primera = within(container).getAllByRole('button')[0] as HTMLButtonElement;
    fireEvent.click(primera);
    expect(primera.getAttribute('aria-pressed')).toBe('true');

    // Otra reserva se lleva la franja: la grilla se refresca y sigue elegida.
    client.setQueryData(establishmentKeys.availability('est-1', 'c1', '2026-12-05'), {
      date: '2026-12-05',
      timezone: 'America/Bogota',
      currency: 'COP',
      spaceId: 'c1',
      slots: slots.map((slot, index) => (index === 0 ? { ...slot, available: false } : slot)),
    });

    await waitFor(() => expect(primera.textContent).toContain('Ocupada'));
    expect(screen.getByText(/ya no está libre/)).toBeTruthy();
    // La franja ocupada que estaba elegida se puede quitar: no queda atrapada.
    expect(primera.disabled).toBe(false);
    fireEvent.click(primera);
    expect(primera.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByText(/ya no está libre/)).toBeNull();

    // Y una ocupada que nunca estuvo elegida no se puede sumar.
    const tercera = within(container).getAllByRole('button')[2] as HTMLButtonElement;
    expect(tercera.disabled).toBe(true);
    fireEvent.click(tercera);
    expect(tercera.getAttribute('aria-pressed')).toBe('false');
  });

  it('avisa cuando faltan cancha, jugador o franja', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));
    expect(await screen.findByText('Selecciona una cancha.')).toBeTruthy();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));
    expect(await screen.findByText('Selecciona al menos una franja libre.')).toBeTruthy();

    await waitForSlots();
    pickSlot();
    fireEvent.change(customerSelect(), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));
    expect(
      await screen.findByText('Selecciona un cliente o escribe la cédula del jugador.'),
    ).toBeTruthy();
    expect(api.createTenantBooking).not.toHaveBeenCalled();
  });

  it('con tarjeta muestra los enlaces de pago de la reserva creada', async () => {
    renderPage();

    fireEvent.change(courtSelect(), { target: { value: 'c1' } });
    await waitFor(() => expect(api.fetchSpaceAvailability).toHaveBeenCalled());
    await waitForSlots();
    fireEvent.change(customerSelect(), { target: { value: 'player-1' } });
    fireEvent.click(screen.getByRole('radio', { name: /Tarjeta/ }));
    pickSlot();
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    const links = await screen.findByRole('dialog', { name: /Enlaces de pago/ });
    expect(
      within(links).getByText(/El servidor envió el enlace al correo del jugador/),
    ).toBeTruthy();
    expect(within(links).getByText('ana@mock.test')).toBeTruthy();
    expect(within(links).getByText('R-99')).toBeTruthy();

    fireEvent.click(within(links).getByRole('button', { name: 'Entendido' }));

    expect(await screen.findByText('Detalle de la reserva · R-99')).toBeTruthy();
    expect(
      within(screen.getByRole('dialog')).getByText('Pendiente de pago'),
    ).toBeTruthy();
  });

  it('muestra el estado vacío y el error de carga', async () => {
    api.fetchEstablishmentBookings.mockResolvedValue({
      items: [],
      nextCursor: null,
      hasMore: false,
    });
    renderPage();

    expect(await screen.findByText('Todavía no hay reservas en esta sede.')).toBeTruthy();

    cleanup();
    api.fetchEstablishmentBookings.mockRejectedValue(
      new ApiError(400, {
        status: 400,
        code: 'BAD_REQUEST',
        message: 'sin conexión',
      }),
    );
    renderPage();

    expect(await screen.findByText('sin conexión')).toBeTruthy();
  });

  it('abre la reserva enlazada completa aunque no esté en la página', async () => {
    // Una reserva con tarjeta pendiente que no viaja en la primera página: el
    // detalle debe conservar el método de pago del objeto resuelto.
    resolve.resolveEstablishmentBooking.mockResolvedValue(
      booking(12, 'pending_payment', 'card'),
    );
    renderPage('/panel/est-1/reservas?reserva=bk-12');

    expect(await screen.findByText('Detalle de la reserva · R-12')).toBeTruthy();
    expect(resolve.resolveEstablishmentBooking).toHaveBeenCalledWith('est-1', 'bk-12');
    const dialog = screen.getByRole('dialog');
    // Sin `paymentMethod` (y sin `booking`) el detalle no monta el cobro con
    // tarjeta: esto prueba que se usa el objeto enlazado, no la página.
    expect(within(dialog).getByRole('region', { name: 'Cobro con tarjeta' })).toBeTruthy();
    expect(within(dialog).getByText('Pendiente de pago')).toBeTruthy();
  });
});
