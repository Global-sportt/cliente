/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicEvent, PublicEventList } from '../api/publicEvents';

const api = vi.hoisted(() => ({
  fetchPublicEvents: vi.fn(),
  collectPublicEventFilters: vi.fn(),
}));

vi.mock('../api/publicEvents', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/publicEvents')>();
  return {
    ...actual,
    fetchPublicEvents: api.fetchPublicEvents,
    collectPublicEventFilters: api.collectPublicEventFilters,
  };
});

import { PublicEventosPage } from './PublicEventosPage';

afterEach(cleanup);

const copa: PublicEvent = {
  id: 'ev-1',
  name: 'Copa Abierta',
  sport: 'Fútbol',
  establishment: {
    id: 'est-1',
    name: 'Sede Norte',
    slug: 'sede-norte',
    city: 'Bogotá',
  },
  startsAt: '2027-01-10T12:00:00.000Z',
  endsAt: '2027-01-11T12:00:00.000Z',
  remainingSlots: 8,
  registrationOpen: true,
};

function list(items: PublicEvent[], total = items.length, totalPages = total === 0 ? 0 : 1): PublicEventList {
  return { items, page: 1, pageSize: 12, total, totalPages };
}

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderPage(path = '/eventos-publicos') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <PublicEventosPage />
        <LocationProbe />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  api.fetchPublicEvents.mockReset();
  api.collectPublicEventFilters.mockReset();
  api.collectPublicEventFilters.mockResolvedValue({
    cities: ['Bogotá', 'Cali'],
    sports: ['Fútbol', 'Baloncesto'],
  });
  api.fetchPublicEvents.mockResolvedValue(list([copa]));
});

describe('PublicEventosPage', () => {
  it('lista los eventos con fecha, sede, cupos y enlace a la ficha', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Copa Abierta' })).toBeTruthy();
    expect(screen.getByText('Sede Norte · Bogotá')).toBeTruthy();
    expect(screen.getByText('8 cupos disponibles')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver evento' }).getAttribute('href')).toBe(
      '/eventos-publicos/ev-1',
    );
    expect(screen.getByText('Mostrando 1 de 1 eventos.')).toBeTruthy();
    expect(api.fetchPublicEvents).toHaveBeenCalledWith({
      city: '',
      sport: '',
      page: 1,
      pageSize: 12,
    });
  });

  it('aplica ciudad y deporte a la consulta y los guarda en la URL', async () => {
    renderPage();

    await screen.findByRole('heading', { name: 'Copa Abierta' });
    await screen.findByRole('option', { name: 'Cali' });
    fireEvent.change(screen.getByLabelText('Ciudad'), { target: { value: 'Cali' } });
    fireEvent.change(screen.getByLabelText('Deporte'), {
      target: { value: 'Baloncesto' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }));

    expect(await screen.findByTestId('location')).toHaveProperty(
      'textContent',
      '/eventos-publicos?city=Cali&sport=Baloncesto',
    );
    expect(api.fetchPublicEvents).toHaveBeenLastCalledWith({
      city: 'Cali',
      sport: 'Baloncesto',
      page: 1,
      pageSize: 12,
    });
  });

  it('lee los filtros de la URL y ofrece limpiarlos', async () => {
    renderPage('/eventos-publicos?city=Bogot%C3%A1');

    expect(await screen.findByRole('heading', { name: 'Eventos filtrados' })).toBeTruthy();
    expect((screen.getByLabelText('Ciudad') as HTMLSelectElement).value).toBe('Bogotá');
    expect(screen.getByRole('link', { name: 'Limpiar filtros' }).getAttribute('href')).toBe(
      '/eventos-publicos',
    );
    expect(api.fetchPublicEvents).toHaveBeenCalledWith(
      expect.objectContaining({ city: 'Bogotá', sport: '' }),
    );
  });

  it('explica el vacío con filtros y deja volver a todos los eventos', async () => {
    api.fetchPublicEvents.mockResolvedValue(list([], 0));
    renderPage('/eventos-publicos?sport=F%C3%BAtbol');

    expect(
      await screen.findByText('No hay eventos publicados con esos filtros.'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver todos los eventos' }).getAttribute('href')).toBe(
      '/eventos-publicos',
    );
    expect(screen.queryByText('Todavía no hay eventos publicados.')).toBeNull();
  });

  it('distingue el vacío real de la API sin filtros', async () => {
    api.fetchPublicEvents.mockResolvedValue(list([], 0));
    renderPage();

    expect(await screen.findByText('Todavía no hay eventos publicados.')).toBeTruthy();
    expect(screen.queryByText('No hay eventos publicados con esos filtros.')).toBeNull();
  });

  it('muestra el error de la API y permite reintentar', async () => {
    api.fetchPublicEvents.mockRejectedValue(new Error('La API no respondió.'));
    renderPage();

    // La consulta reintenta una vez (retry: 1) antes de declararse en error.
    expect(await screen.findByRole('alert', {}, { timeout: 3_000 })).toHaveProperty(
      'textContent',
      expect.stringContaining('La API no respondió.'),
    );

    api.fetchPublicEvents.mockResolvedValue(list([copa]));
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('heading', { name: 'Copa Abierta' })).toBeTruthy();
  });

  it('carga la siguiente página del contrato sin duplicar la primera', async () => {
    api.fetchPublicEvents
      .mockResolvedValueOnce(list([copa], 2, 2))
      .mockResolvedValueOnce({ ...list([{ ...copa, id: 'ev-2', name: 'Copa Dos' }], 2, 2), page: 2 });
    renderPage();

    await screen.findByRole('heading', { name: 'Copa Abierta' });
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más eventos' }));

    expect(await screen.findByRole('heading', { name: 'Copa Dos' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { name: /^Copa/ })).toHaveLength(2);
    expect(api.fetchPublicEvents).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
    );
  });

  it('no bloquea el listado si fallan las facetas de los selectores', async () => {
    api.collectPublicEventFilters.mockRejectedValue(new Error('sin facetas'));
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Copa Abierta' })).toBeTruthy();
    expect(
      await screen.findByText(/No pudimos cargar las opciones de ciudad y deporte/),
    ).toBeTruthy();
  });
});
