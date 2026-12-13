/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Booking } from '../api/bookings';
import { installTransport } from '../api/testTransport';
import { ClientBookingsPage } from './ClientBookingsPage';

const active: Booking = {
  id: '11111111-1111-4111-8111-111111111111',
  publicCode: 'ACT-1',
  establishmentId: 'e-1',
  spaceId: 's-1',
  playerId: 'p-1',
  createdByUserId: 'p-1',
  startsAt: '2026-12-20T14:00:00.000Z',
  endsAt: '2026-12-20T15:00:00.000Z',
  status: 'confirmed',
  paymentMethod: 'cash',
  totalMinor: '25000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-13T17:00:00.000Z',
  updatedAt: '2026-12-13T18:00:00.000Z',
  establishment: { id: 'e-1', name: 'Sede Norte', timezone: 'America/Bogota' },
  space: { id: 's-1', name: 'Cancha 1' },
};

const past: Booking = {
  ...active,
  id: '22222222-2222-4222-8222-222222222222',
  publicCode: 'OLD-1',
  status: 'completed',
  space: { id: 's-2', name: 'Cancha 2' },
};

let transport: ReturnType<typeof installTransport>;

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ClientBookingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  transport.restore();
});

beforeEach(() => {
  document.cookie = 'reservas_csrf=csrf-1';
  transport = installTransport(() => ({
    status: 200,
    data: { items: [active, past], nextCursor: null, hasMore: false },
  }));
});

describe('ClientBookingsPage', () => {
  it('muestra solo las reservas activas y enlaza a su chat', async () => {
    renderPage();

    expect(await screen.findByText('Cancha 1')).toBeTruthy();
    expect(screen.queryByText('Cancha 2')).toBeNull();

    const card = screen.getByRole('link', { name: /Cancha 1/ });
    expect(card.getAttribute('href')).toBe(
      '/cuenta/reservas/11111111-1111-4111-8111-111111111111',
    );
    expect(screen.getByText('Hablar con el administrador')).toBeTruthy();
  });

  it('permite ver el historial al desmarcar el filtro', async () => {
    renderPage();

    await screen.findByText('Cancha 1');
    fireEvent.click(screen.getByLabelText('Solo reservas activas'));

    expect(await screen.findByText('Cancha 2')).toBeTruthy();
    expect(screen.getByText('Ver detalle')).toBeTruthy();
  });

  it('pide la siguiente página del cursor en vez de cortar el historial', async () => {
    const third: Booking = {
      ...active,
      id: '33333333-3333-4333-8333-333333333333',
      publicCode: 'ACT-3',
      space: { id: 's-3', name: 'Cancha 3' },
    };
    const pageRequests: Array<string | null | undefined> = [];
    transport.setHandler((config) => {
      const params = (config as { params?: { cursor?: string } }).params;
      pageRequests.push(params?.cursor ?? null);
      return params?.cursor
        ? { status: 200, data: { items: [third], nextCursor: null, hasMore: false } }
        : {
            status: 200,
            data: { items: [active], nextCursor: 'cursor-2', hasMore: true },
          };
    });

    renderPage();

    expect(await screen.findByText('Cancha 1')).toBeTruthy();
    expect(screen.queryByText('Cancha 3')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Cargar más reservas' }));

    expect(await screen.findByText('Cancha 3')).toBeTruthy();
    expect(pageRequests).toEqual([null, 'cursor-2']);
    // La lista acumula las páginas: la primera sigue visible.
    expect(screen.getByText('Cancha 1')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cargar más reservas' })).toBeNull();
  });
});
