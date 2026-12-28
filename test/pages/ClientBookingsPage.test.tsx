/** @vitest-environment jsdom */
import { makeHttp200Items, makeThird, makeHttp200Items2 } from './mocks/ClientBookingsPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Booking } from '../../src/api/bookings';
import { installTransport } from '../api/mocks/testTransport.mock';
import { ClientBookingsPage } from '../../src/pages/ClientBookingsPage';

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
  transport = installTransport(() => (makeHttp200Items()));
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
    const third: Booking = makeThird();
    const pageRequests: Array<string | null | undefined> = [];
    transport.setHandler((config) => {
      const params = (config as { params?: { cursor?: string } }).params;
      pageRequests.push(params?.cursor ?? null);
      return params?.cursor
        ? { status: 200, data: { items: [third], nextCursor: null, hasMore: false } }
        : makeHttp200Items2();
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
