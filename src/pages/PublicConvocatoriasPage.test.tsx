/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../api/bookings';
import {
  joinConvocatoria,
  launchConvocatoria,
  resetConvocatorias,
} from '../mocks/convocatoriasStore';
import { PublicConvocatoriasPage } from './PublicConvocatoriasPage';

const state = vi.hoisted(() => ({
  auth: 'authenticated' as 'authenticated' | 'anonymous',
  canLaunch: true,
  canCreate: true,
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    status: state.auth,
    user: state.auth === 'authenticated' ? { id: 'player-1' } : null,
  }),
}));
vi.mock('../auth/useCapabilities', () => ({
  useCapabilities: () => ({
    requireCapability: (code: string) => state.canLaunch && code === 'convocatorias.lanzar',
    isLoading: false,
    error: null,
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

afterEach(() => {
  cleanup();
  toast.success.mockReset();
  toast.error.mockReset();
});

beforeEach(() => {
  resetConvocatorias();
  state.auth = 'authenticated';
  state.canLaunch = true;
  state.canCreate = true;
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
  it('muestra el vacío honesto sin inventar convocatorias', () => {
    state.auth = 'anonymous';
    renderPage();

    expect(screen.getByText('Todavía no hay convocatorias abiertas.')).toBeTruthy();
    expect(screen.getByText(/No mostramos convocatorias de ejemplo/)).toBeTruthy();
    expect(
      screen.getByText(/Inicia sesión para lanzar una convocatoria/),
    ).toBeTruthy();
  });

  it('no monta el formulario si el plan no incluye convocatorias', async () => {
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

  it('lanza una convocatoria desde una reserva propia', async () => {
    renderPage();

    fireEvent.change(await screen.findByLabelText('Reserva'), {
      target: { value: booking.id },
    });
    fireEvent.change(screen.getByLabelText('Descripción'), {
      target: { value: 'Busco dos jugadores para completar el equipo.' },
    });
    fireEvent.change(screen.getByLabelText('Cupos'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lanzar convocatoria' }));

    expect(await screen.findByText('Busco dos jugadores para completar el equipo.')).toBeTruthy();
    expect(screen.getByText('0/3 cupos · quedan 3')).toBeTruthy();
    expect(toast.success).toHaveBeenCalled();
  });

  it('permite unirse hasta completar los cupos', () => {
    launchConvocatoria({
      establishmentId: 'est-1',
      bookingId: 'booking-9',
      spaceName: null,
      startsAt: '2030-02-01T15:00:00.000Z',
      description: 'Convocatoria de otra persona',
      slots: 2,
      createdByUserId: 'organizer',
    });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Unirme' }));

    expect(screen.getByText('Ya estás anotado.')).toBeTruthy();
    expect(screen.getByText('1/2 cupos · quedan 1')).toBeTruthy();
    expect(toast.success).toHaveBeenCalled();
  });

  it('cierra la acción cuando ya no quedan cupos', () => {
    const created = launchConvocatoria({
      establishmentId: 'est-1',
      bookingId: 'booking-8',
      spaceName: null,
      startsAt: '2030-03-01T15:00:00.000Z',
      description: 'Convocatoria llena',
      slots: 2,
      createdByUserId: 'organizer',
    });
    // Dos jugadores ya se unieron antes de abrir la página.
    joinConvocatoria(created.id, 'player-2');
    joinConvocatoria(created.id, 'player-3');

    renderPage();

    const full = screen.getByRole('button', {
      name: 'Cupos completos',
    }) as HTMLButtonElement;
    expect(full.disabled).toBe(true);
  });
});
