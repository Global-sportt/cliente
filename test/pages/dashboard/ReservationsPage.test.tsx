/** @vitest-environment jsdom */
import {
  sampleData,
  booking,
  bookings,
  slots,
  baseData,
  makeItemsAndNextCursor,
  mockNextCursor,
  makeSpaceAvailabilityResponse,
  makeCreditFromBookingResponse,
  makeBookingNotCreditableError,
  makeInput,
  makeInput2,
  makeCardPaymentTotalRequiredError,
  makeCodigoDeDescuentoInput,
  makeCodigoDeDescuentoInput2,
  mockDate,
  mockSpaceId,
  mockId,
  mockAccessToken,
  makeHttp204Response,
  mockEmail,
  mockPassword,
  mockBooking,
  makeSlotTakenError,
  makeSlotTakenError2,
  makeSlotTakenError3,
  mockBooking2,
  mockBooking3,
  mockAvailability,
  makeInput3,
  makeEstablishmentBookingsResponse,
  makeBadRequestError,
  switchedVenue,
} from './mocks/ReservationsPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking, PaymentMethod } from '../../../src/api/venue';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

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

vi.mock('../../../src/api/venue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/venue')>();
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

vi.mock('../../../src/api/bookings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/bookings')>();
  return { ...actual, fetchEstablishmentBookings: api.fetchEstablishmentBookings };
});

vi.mock('../../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/establishments')>();
  return { ...actual, fetchSpaceAvailability: api.fetchSpaceAvailability };
});

vi.mock('../../../src/api/credits', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/credits')>();
  return { ...actual, createCreditFromBooking: api.createCreditFromBooking };
});

vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'credit:manage' ? api.permissions.creditManage : true,
  }),
}));

vi.mock('../../../src/dashboard/useVenueContext', () => ({
  useVenueContext: () => ({ venues: [], establishmentId: initialStateData.estId }),
}));

vi.mock('../../../src/dashboard/useVenueData', () => ({
  useVenueData: () => api.data,
}));

const resolve = vi.hoisted(() => ({ resolveEstablishmentBooking: vi.fn() }));

vi.mock('../../../src/api/resolveBooking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/resolveBooking')>();
  return {
    ...actual,
    resolveEstablishmentBooking: resolve.resolveEstablishmentBooking,
  };
});

import { ToastProvider } from '../../../src/components/ToastProvider';
import { ApiError, login, logout } from '../../../src/api/client';
import { establishmentKeys } from '../../../src/api/establishments';
import { installTransport } from '../../api/mocks/testTransport.mock';
import { PREVIEW_USER } from '../../../src/auth/routePreview';
import { ReservationsPage } from '../../../src/pages/dashboard/ReservationsPage';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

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
          return Promise.resolve(makeItemsAndNextCursor());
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
          nextCursor: mockNextCursor,
          hasMore: true,
        });
      },
    );
    api.fetchSpaceAvailability.mockResolvedValue(makeSpaceAvailabilityResponse());
    api.createTenantBooking.mockImplementation(
      (_id: string, input: Record<string, unknown>) =>
        Promise.resolve({
          ...booking(sampleData.bookingValue, input.paymentMethod === 'card' ? 'pending_payment' : 'confirmed', input.paymentMethod as PaymentMethod),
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
    api.createCreditFromBooking.mockResolvedValue(makeCreditFromBookingResponse());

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
      new ApiError(409, makeBookingNotCreditableError()),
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

    fireEvent.change(courtSelect(), makeInput());
    await waitFor(() => expect(api.fetchSpaceAvailability).toHaveBeenCalled());
    await waitForSlots();

    fireEvent.change(customerSelect(), makeInput2());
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
      new ApiError(422, makeCardPaymentTotalRequiredError()),
    );
    renderPage();

    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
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

    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
    fireEvent.change(screen.getByLabelText(/Código de descuento/), makeCodigoDeDescuentoInput());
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

    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
    pickSlot(sampleData.zero);
    pickSlot(sampleData.pickSlotValue);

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

    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
    fireEvent.change(screen.getByLabelText(/Código de descuento/), makeCodigoDeDescuentoInput2());
    pickSlot(sampleData.zero);
    pickSlot(sampleData.pickSlotValue);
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
      date: mockDate,
      timezone: sampleData.timezone,
      currency: sampleData.currency,
      spaceId: mockSpaceId,
      slots: [slots[0], { ...slots[1], available: false }, { ...slots[2], available: true }],
    });

    renderPage();

    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
    pickSlot(sampleData.zero);
    pickSlot(sampleData.pickSlotValue2);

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
      date: mockDate,
      timezone: sampleData.timezone,
      currency: sampleData.currency,
      spaceId: mockSpaceId,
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

    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
    pickSlot(sampleData.zero);
    pickSlot(sampleData.pickSlotValue2);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() => expect(api.createTenantBooking).toHaveBeenCalledTimes(1));

    const transport = installTransport(({ url }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: {
            user: { ...PREVIEW_USER, id: mockId },
            accessToken: mockAccessToken,
          },
        };
      }
      if (url === '/auth/logout') return makeHttp204Response();
      throw new Error(`Solicitud inesperada: ${url}`);
    });
    try {
      // Otra cuenta entra con la primera reserva todavía en vuelo: su
      // respuesta no se da por buena y la segunda franja no se escribe.
      await logout();
      await login(mockEmail, mockPassword);
      finishFirst(booking(sampleData.bookingValue, mockBooking));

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
      date: mockDate,
      timezone: sampleData.timezone,
      currency: sampleData.currency,
      spaceId: mockSpaceId,
      slots: [slots[0], { ...slots[1], available: false }, { ...slots[2], available: true }],
    });

    renderPage();

    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
    fireEvent.change(screen.getByLabelText(/Código de descuento/), makeCodigoDeDescuentoInput2());
    pickSlot(sampleData.zero);
    pickSlot(sampleData.pickSlotValue2);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    expect(
      await screen.findByText(
        'El código se consume una sola vez: selecciona franjas consecutivas.',
      ),
    ).toBeTruthy();
    expect(api.createTenantBooking).not.toHaveBeenCalled();
  });

  it('ignora un conflicto que llega después de cambiar de sede', async () => {
    let rejectBooking!: (error: unknown) => void;
    api.createTenantBooking.mockImplementation(() => new Promise((_resolve, reject) => { rejectBooking = reject; }));
    const view = renderPage();
    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
    pickSlot(sampleData.zero);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));
    await waitFor(() => expect(api.createTenantBooking).toHaveBeenCalledTimes(1));
    api.data = { ...api.data, ...switchedVenue };
    view.rerender();
    await act(async () => { rejectBooking(new ApiError(409, makeSlotTakenError())); });
    await waitFor(() => expect(view.client.getMutationCache().getAll().some(m => m.state.status === 'error')).toBe(true));
    expect(document.querySelector('.dash-range.is-conflict')).toBeNull();
  });

  it('descarta alternativas de la sede anterior al cambiar de moneda', async () => {
    api.createTenantBooking.mockRejectedValue(new ApiError(409, makeSlotTakenError()));
    const view = renderPage();
    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
    pickSlot(sampleData.zero);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));
    await waitFor(() => expect(document.querySelector('.dash-range.is-conflict')).not.toBeNull());
    api.data = { ...api.data, ...switchedVenue };
    view.rerender();
    await waitFor(() => expect(document.querySelector('.dash-range.is-conflict')).toBeNull());
  });

  it('conserva el formulario y ofrece alternativas cuando el servidor responde 409', async () => {
    api.createTenantBooking.mockRejectedValue(
      new ApiError(409, makeSlotTakenError()),
    );

    renderPage();

    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
    fireEvent.change(screen.getByLabelText(/Código de descuento/), makeCodigoDeDescuentoInput2());
    fireEvent.click(screen.getByRole('radio', { name: /Tarjeta/ }));
    pickSlot(sampleData.zero);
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
      new ApiError(409, makeSlotTakenError2()),
    );

    renderPage();

    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
    fireEvent.change(screen.getByLabelText(/Código de descuento/), makeCodigoDeDescuentoInput2());
    fireEvent.click(screen.getByRole('radio', { name: /Tarjeta/ }));
    pickSlot(sampleData.zero);
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));

    await waitFor(() =>
      expect(document.querySelector('.dash-range.is-conflict')).toBeTruthy(),
    );

    // El dueño suelta la franja que se ocupó y elige otra hora en la grilla.
    pickSlot(sampleData.zero);
    pickSlot(sampleData.pickSlotValue);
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
        return makeSlotTakenError3();
      }
      return {
        status: 201,
        data: {
          ...booking(sampleData.bookingValue, mockBooking2, mockBooking3),
          spaceId: body.spaceId,
          playerId: body.playerId,
          startsAt: body.startsAt,
          endsAt: body.endsAt,
        },
      };
    });

    try {
      renderPage();

      fireEvent.change(courtSelect(), makeInput());
      await waitForSlots();
      fireEvent.change(customerSelect(), makeInput2());
      fireEvent.change(screen.getByLabelText(/Código de descuento/), makeCodigoDeDescuentoInput2());
      fireEvent.click(screen.getByRole('radio', { name: /Tarjeta/ }));
      pickSlot(sampleData.zero);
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

    fireEvent.change(courtSelect(), makeInput());
    await waitForSlots();

    const container = document.querySelector('.dash-slots') as HTMLElement;
    const primera = within(container).getAllByRole('button')[0] as HTMLButtonElement;
    fireEvent.click(primera);
    expect(primera.getAttribute('aria-pressed')).toBe('true');

    // Otra reserva se lleva la franja: la grilla se refresca y sigue elegida.
    client.setQueryData(establishmentKeys.availability(mockAvailability, 'c1', mockDate), {
      date: mockDate,
      timezone: sampleData.timezone,
      currency: sampleData.currency,
      spaceId: mockSpaceId,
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

    fireEvent.change(courtSelect(), makeInput());
    fireEvent.change(customerSelect(), makeInput2());
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));
    expect(await screen.findByText('Selecciona al menos una franja libre.')).toBeTruthy();

    await waitForSlots();
    pickSlot();
    fireEvent.change(customerSelect(), makeInput3());
    fireEvent.click(screen.getByRole('button', { name: 'Crear Reserva' }));
    expect(
      await screen.findByText('Selecciona un cliente o escribe la cédula del jugador.'),
    ).toBeTruthy();
    expect(api.createTenantBooking).not.toHaveBeenCalled();
  });

  it('con tarjeta muestra los enlaces de pago de la reserva creada', async () => {
    renderPage();

    fireEvent.change(courtSelect(), makeInput());
    await waitFor(() => expect(api.fetchSpaceAvailability).toHaveBeenCalled());
    await waitForSlots();
    fireEvent.change(customerSelect(), makeInput2());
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
    api.fetchEstablishmentBookings.mockResolvedValue(makeEstablishmentBookingsResponse());
    renderPage();

    expect(await screen.findByText('Todavía no hay reservas en esta sede.')).toBeTruthy();

    cleanup();
    api.fetchEstablishmentBookings.mockRejectedValue(
      new ApiError(400, makeBadRequestError()),
    );
    renderPage();

    expect(await screen.findByText('sin conexión')).toBeTruthy();
  });

  it('abre la reserva enlazada completa aunque no esté en la página', async () => {
    // Una reserva con tarjeta pendiente que no viaja en la primera página: el
    // detalle debe conservar el método de pago del objeto resuelto.
    resolve.resolveEstablishmentBooking.mockResolvedValue(
      booking(sampleData.bookingValue2, mockBooking2, mockBooking3),
    );
    renderPage(sampleData.panelEst1ReservasRoute);

    expect(await screen.findByText('Detalle de la reserva · R-12')).toBeTruthy();
    expect(resolve.resolveEstablishmentBooking).toHaveBeenCalledWith('est-1', 'bk-12');
    const dialog = screen.getByRole('dialog');
    // Sin `paymentMethod` (y sin `booking`) el detalle no monta el cobro con
    // tarjeta: esto prueba que se usa el objeto enlazado, no la página.
    expect(within(dialog).getByRole('region', { name: 'Cobro con tarjeta' })).toBeTruthy();
    expect(within(dialog).getByText('Pendiente de pago')).toBeTruthy();
  });
});
