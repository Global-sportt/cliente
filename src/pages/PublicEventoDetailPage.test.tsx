/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { PublicEvent } from '../api/publicEvents';

const api = vi.hoisted(() => ({ fetchPublicEvent: vi.fn() }));
const auth = vi.hoisted(() => ({ status: 'loading' as string }));

vi.mock('../api/publicEvents', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/publicEvents')>();
  return { ...actual, fetchPublicEvent: api.fetchPublicEvent };
});
vi.mock('../auth/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../auth/AuthProvider')>();
  return { ...actual, useOptionalAuth: () => ({ status: auth.status }) };
});

import { PublicEventoDetailPage } from './PublicEventoDetailPage';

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

function LoginProbe() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  return <p>login desde {from ?? 'sin-destino'}</p>;
}

function renderPage(eventId = 'ev-1') {
  render(
    <MemoryRouter initialEntries={[`/eventos-publicos/${eventId}`]}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <Routes>
          <Route path="/eventos-publicos/:eventId" element={<PublicEventoDetailPage />} />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  api.fetchPublicEvent.mockReset();
  api.fetchPublicEvent.mockResolvedValue(copa);
  auth.status = 'loading';
});

describe('PublicEventoDetailPage', () => {
  it('muestra fecha, sede, cupos e inscripción del evento', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Copa Abierta' })).toBeTruthy();
    expect(screen.getAllByText(/Sede Norte/).length).toBeGreaterThan(0);
    expect(screen.getByText('8 cupos disponibles')).toBeTruthy();
    expect(screen.getByText('Inscripción abierta')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sede Norte' }).getAttribute('href')).toBe(
      '/sedes/sede-norte',
    );
    expect(api.fetchPublicEvent).toHaveBeenCalledWith('ev-1');
  });

  it('sin sesión pide login y vuelve a este evento', async () => {
    auth.status = 'unauthenticated';
    renderPage();

    const cta = await screen.findByRole('link', {
      name: 'Inicia sesión para inscribirte',
    });
    expect(cta.getAttribute('href')).toBe('/login');
    expect(screen.getByText(/volverás a este evento/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Inscribirme' })).toBeNull();

    fireEvent.click(cta);

    // El login recibe el evento como destino para volver a esta ficha.
    expect(await screen.findByText('login desde /eventos-publicos/ev-1')).toBeTruthy();
  });

  it('con sesión enlaza el flujo real de inscripción del portal', async () => {
    auth.status = 'authenticated';
    renderPage();

    const cta = await screen.findByRole('link', { name: 'Inscribirme' });
    expect(cta.getAttribute('href')).toBe('/eventos/ev-1');
    expect(screen.queryByRole('link', { name: 'Inicia sesión para inscribirte' })).toBeNull();
  });

  it('no ofrece CTA cuando la API cerró la inscripción', async () => {
    auth.status = 'authenticated';
    api.fetchPublicEvent.mockResolvedValue({ ...copa, registrationOpen: false });
    renderPage();

    expect(await screen.findByText('Inscripción cerrada. Consulta otros eventos abiertos.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Inscribirme' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Inicia sesión para inscribirte' })).toBeNull();
  });

  it('no inventa cupos cuando la sede no los publica', async () => {
    api.fetchPublicEvent.mockResolvedValue({ ...copa, remainingSlots: null });
    renderPage();

    expect(
      await screen.findByText('La sede no publica cupos disponibles'),
    ).toBeTruthy();
  });

  it('trata el 404 como evento no disponible sin reintentar', async () => {
    api.fetchPublicEvent.mockRejectedValue(
      new ApiError(404, {
        status: 404,
        code: 'NOT_FOUND',
        message: 'No existe',
        trace_id: 't1',
      }),
    );
    renderPage('ev-inexistente');

    expect(await screen.findByRole('heading', { name: 'No encontramos este evento' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver todos los eventos' }).getAttribute('href')).toBe(
      '/eventos-publicos',
    );
    expect(api.fetchPublicEvent).toHaveBeenCalledTimes(1);
  });

  it('trata el 400 de un id sin formato UUID como ficha inexistente', async () => {
    api.fetchPublicEvent.mockRejectedValue(
      new ApiError(400, {
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'id must be a UUID',
        trace_id: 't3',
      }),
    );
    renderPage('no-es-uuid');

    expect(await screen.findByRole('heading', { name: 'No encontramos este evento' })).toBeTruthy();
    expect(api.fetchPublicEvent).toHaveBeenCalledTimes(1);
  });

  it('muestra el error de la API y permite reintentar', async () => {
    api.fetchPublicEvent.mockRejectedValue(
      new ApiError(500, {
        status: 500,
        code: 'SERVER',
        message: 'Falló',
        trace_id: 't2',
      }),
    );
    renderPage();

    // La consulta reintenta una vez (retry: 1) antes de declararse en error.
    expect(
      await screen.findByRole('heading', { name: 'Evento no disponible' }, { timeout: 3_000 }),
    ).toBeTruthy();

    api.fetchPublicEvent.mockResolvedValue(copa);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('heading', { name: 'Copa Abierta' })).toBeTruthy();
  });
});
