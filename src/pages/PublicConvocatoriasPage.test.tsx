/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { Booking } from '../api/bookings';
import type { Call } from '../api/calls';
import { PublicConvocatoriasPage } from './PublicConvocatoriasPage';

const state = vi.hoisted(() => ({
  auth: 'authenticated' as 'authenticated' | 'anonymous',
  canLaunch: true,
  canCreate: true,
  planError: null as null | 403 | 500,
  calls: [] as Call[],
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const capabilitiesRefetch = vi.hoisted(() => vi.fn());

const api = vi.hoisted(() => ({
  fetchCalls: vi.fn(),
  createCall: vi.fn(),
  joinCall: vi.fn(),
}));

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    status: state.auth,
    user: state.auth === 'authenticated' ? { id: 'player-1' } : null,
  }),
}));
vi.mock('../auth/useCapabilities', () => ({
  useCapabilities: () => ({
    context:
      state.planError === null
        ? {
            establishmentId: 'est-1',
            plan: { id: 'premium', name: 'Premium' },
            permissions: {},
            capabilities: state.canLaunch ? ['convocatorias.lanzar'] : [],
          }
        : null,
    requireCapability: (code: string) =>
      state.canLaunch && code === 'convocatorias.lanzar',
    isLoading: false,
    error:
      state.planError === null
        ? null
        : new ApiError(state.planError, {
            status: state.planError,
            code: 'PLAN',
            message: 'No disponible',
          }),
    refetch: capabilitiesRefetch,
  }),
}));
vi.mock('../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) => state.canCreate && code === 'call:create',
    permissions: {},
    isLoading: false,
  }),
}));
vi.mock('../components/ToastProvider', () => ({
  useToast: () => toast,
}));
vi.mock('../api/bookings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/bookings')>();
  return {
    ...actual,
    fetchMyBookings: vi.fn(async () => ({
      items: [booking],
      nextCursor: null,
      hasMore: false,
    })),
  };
});
vi.mock('../api/calls', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/calls')>();
  return {
    ...actual,
    fetchCalls: api.fetchCalls,
    createCall: api.createCall,
    joinCall: api.joinCall,
  };
});

const booking: Booking = {
  id: 'booking-1',
  publicCode: 'R-100',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
  createdByUserId: 'player-1',
  startsAt: '2030-01-01T15:00:00.000Z',
  endsAt: '2030-01-01T16:00:00.000Z',
  status: 'confirmed',
  paymentMethod: 'card',
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
};

function call(overrides: Partial<Call> = {}): Call {
  return {
    id: 'call-1',
    establishmentId: 'est-1',
    description: 'Convocatoria de otra persona',
    slots: 2,
    status: 'open',
    joinedCount: 0,
    remainingSlots: 2,
    createdAt: '2026-12-10T10:00:00.000Z',
    joinedByMe: false,
    organizedByMe: false,
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  toast.success.mockReset();
  toast.error.mockReset();
});

beforeEach(() => {
  state.auth = 'authenticated';
  state.canLaunch = true;
  state.canCreate = true;
  state.planError = null;
  state.calls = [];
  capabilitiesRefetch.mockReset();
  api.fetchCalls.mockReset();
  api.createCall.mockReset();
  api.joinCall.mockReset();
  api.fetchCalls.mockImplementation(async () => ({
    items: state.calls,
    nextCursor: null,
    hasMore: false,
  }));
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PublicConvocatoriasPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('convocatorias públicas', () => {
  it('pide sesión y no consulta el listado sin usuario', () => {
    state.auth = 'anonymous';
    renderPage();

    expect(
      screen.getByText(/Inicia sesión para ver las convocatorias/),
    ).toBeTruthy();
    expect(api.fetchCalls).not.toHaveBeenCalled();
  });

  it('muestra el vacío honesto sin inventar convocatorias', async () => {
    renderPage();

    expect(
      await screen.findByText('Todavía no hay convocatorias abiertas.'),
    ).toBeTruthy();
    expect(screen.getByText(/No mostramos convocatorias de ejemplo/)).toBeTruthy();
    expect(api.fetchCalls).toHaveBeenCalledWith({ limit: 50, cursor: undefined });
  });

  it('no monta el formulario si el plan de la sede no incluye convocatorias', async () => {
    state.canLaunch = false;
    renderPage();

    fireEvent.change(await screen.findByLabelText('Reserva'), {
      target: { value: booking.id },
    });

    expect(screen.queryByLabelText('Descripción')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Lanzar convocatoria' })).toBeNull();
    expect(
      screen.getByText(/El plan de esta sede no incluye convocatorias/),
    ).toBeTruthy();
  });

  it('lanza la convocatoria contra el API desde una reserva propia', async () => {
    api.createCall.mockImplementation(async (bookingId: string, input) => {
      const created = call({
        id: 'call-new',
        description: input.description,
        slots: input.slots,
        remainingSlots: input.slots,
        organizedByMe: true,
        bookingId,
      });
      state.calls = [...state.calls, created];
      return created;
    });

    renderPage();

    fireEvent.change(await screen.findByLabelText('Reserva'), {
      target: { value: booking.id },
    });
    fireEvent.change(screen.getByLabelText('Descripción'), {
      target: { value: 'Busco dos jugadores para completar el equipo.' },
    });
    fireEvent.change(screen.getByLabelText('Cupos'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lanzar convocatoria' }));

    expect(await screen.findByText('0/3 cupos · quedan 3')).toBeTruthy();
    expect(
      screen.getByText('Busco dos jugadores para completar el equipo.'),
    ).toBeTruthy();
    expect(api.createCall).toHaveBeenCalledWith('booking-1', {
      description: 'Busco dos jugadores para completar el equipo.',
      slots: 3,
    });
    expect(toast.success).toHaveBeenCalled();
  });

  it('valida antes de llamar al API', async () => {
    renderPage();

    fireEvent.change(await screen.findByLabelText('Reserva'), {
      target: { value: booking.id },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lanzar convocatoria' }));

    expect(
      await screen.findByText(/Describe la convocatoria en al menos 10 caracteres/),
    ).toBeTruthy();
    expect(api.createCall).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('permite unirse y refresca el cupo que devolvió el servidor', async () => {
    state.calls = [call()];
    api.joinCall.mockImplementation(async (callId: string) => {
      const updated = call({
        id: callId,
        joinedCount: 1,
        remainingSlots: 1,
        joinedByMe: true,
      });
      state.calls = [updated];
      return updated;
    });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Unirme' }));

    expect(await screen.findByText('Ya estás anotado.')).toBeTruthy();
    expect(api.joinCall).toHaveBeenCalledWith('call-1');
    expect(screen.getByText('1/2 cupos · quedan 1')).toBeTruthy();
    expect(toast.success).toHaveBeenCalled();
  });

  it('explica el 409 del servidor al unirse y no inventa el cupo', async () => {
    state.calls = [call()];
    const { ApiError } = await import('../api/client');
    api.joinCall.mockRejectedValue(
      new ApiError(409, { status: 409, code: 'CALL_FULL', message: 'x' }),
    );

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Unirme' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith({ message: 'Ya no quedan cupos.' }),
    );
    expect(screen.getByText('0/2 cupos · quedan 2')).toBeTruthy();
  });

  it('cierra la acción cuando ya no quedan cupos', async () => {
    state.calls = [
      call({
        id: 'call-full',
        description: 'Convocatoria llena',
        joinedCount: 2,
        remainingSlots: 0,
      }),
    ];

    renderPage();

    const full = (await screen.findByRole('button', {
      name: 'Cupos completos',
    })) as HTMLButtonElement;
    expect(full.disabled).toBe(true);
  });

  it('sigue ofreciendo el formulario si el jugador no puede leer el plan (403) y la API decide', async () => {
    state.planError = 403;
    renderPage();

    fireEvent.change(await screen.findByLabelText('Reserva'), {
      target: { value: booking.id },
    });

    expect(await screen.findByLabelText('Descripción')).toBeTruthy();
    expect(screen.getByText(/No pudimos leer el plan de esta sede/)).toBeTruthy();
  });

  it('no monta el formulario si el plan no se pudo verificar (500) y ofrece reintentar', async () => {
    state.planError = 500;
    renderPage();

    fireEvent.change(await screen.findByLabelText('Reserva'), {
      target: { value: booking.id },
    });

    expect(
      await screen.findByText(/La API respondió con un error al leer el plan/),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Descripción')).toBeNull();
    // La página no se rompe: las convocatorias ajenas siguen visibles.
    expect(screen.getByRole('heading', { name: 'Lanzar convocatoria' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar plan' }));
    expect(capabilitiesRefetch).toHaveBeenCalled();
  });

  it('no bloquea la adhesión a una convocatoria ajena cuando el plan no incluye lanzarlas', async () => {
    state.canLaunch = false;
    state.calls = [call()];
    api.joinCall.mockImplementation(async (callId: string) => {
      const updated = call({ id: callId, joinedCount: 1, remainingSlots: 1, joinedByMe: true });
      state.calls = [updated];
      return updated;
    });

    renderPage();

    // El formulario de lanzar queda fuera, pero unirse a otro jugador no es una
    // capacidad de la sede: la API decide y el botón sigue disponible.
    const join = (await screen.findByRole('button', { name: 'Unirme' })) as HTMLButtonElement;
    expect(join.disabled).toBe(false);

    fireEvent.click(join);

    expect(await screen.findByText('Ya estás anotado.')).toBeTruthy();
    expect(api.joinCall).toHaveBeenCalledWith('call-1');
  });
});
