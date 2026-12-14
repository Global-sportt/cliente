/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Promotion } from '../../api/discounts';
import { installTransport, type TransportReply } from '../../api/testTransport';
import { PromocionesPage } from './PromocionesPage';

/**
 * Edición de una promoción cuando la zona de la sede llega tarde o falla.
 *
 * Los días de vigencia se leen del instante en la zona de la sede: precargar el
 * borrador antes de conocerla mostraría otro día (un día antes en Bogotá frente
 * a Auckland) y el PATCH movería la vigencia sin que el dueño lo pidiera.
 */

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('../../components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => null,
}));
vi.mock('../../components/ToastProvider', () => ({
  useToast: () => toast,
}));
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: () => true,
    permissions: {},
    membershipStatus: 'active',
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    snapshot: null,
  }),
}));
vi.mock('../../dashboard/useOwnerCourts', () => ({
  useOwnerCourts: () => ({
    venues: [{ id: 'est-1', name: 'Sede Norte' }],
    pendingEstablishments: false,
    spaces: [],
    bookingsToday: [],
    courtsById: new Map(),
  }),
}));

/** Ficha de la sede: la prueba decide cuándo y qué responde. */
const venueDetail = vi.hoisted(() => ({
  mode: 'pending' as 'pending' | 'missing' | 'ready',
  timezone: 'Pacific/Auckland',
  deferred: null as Promise<TransportReply> | null,
  resolve: null as (() => void) | null,
}));

const promotion: Promotion = {
  id: 'promo-1',
  establishmentId: 'est-1',
  name: 'Noche de fútbol',
  description: 'Partidos después de las 8',
  active: true,
  // Cierre del 20 de diciembre de Bogotá: en Auckland ya es el día 20 a las
  // 17:59, en Bogotá todavía el 19 a las 23:59.
  startsAt: '2026-12-01T05:00:00.000Z',
  endsAt: '2026-12-20T04:59:59.999Z',
  space: null,
  discountCode: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

let transport: ReturnType<typeof installTransport>;

/** El listado falla una vez y luego responde: prueba del reintento. */
const listFails = vi.hoisted(() => ({ value: false }));

function handler(config: { url?: string; method?: string; data?: unknown }): TransportReply | Promise<TransportReply> {
  const url = config.url ?? '';
  const method = (config.method ?? 'get').toLowerCase();

  if (url === '/establishments/est-1' && method === 'get') {
    if (venueDetail.mode === 'pending' && venueDetail.deferred) return venueDetail.deferred;
    if (venueDetail.mode === 'missing') {
      return { status: 404, data: { code: 'NOT_FOUND', message: 'Sede no encontrada.' } };
    }
    return {
      status: 200,
      data: { id: 'est-1', name: 'Sede Norte', timezone: venueDetail.timezone },
    };
  }
  if (url.endsWith('/promotions') && method === 'get') {
    if (listFails.value) {
      return { status: 403, data: { code: 'FORBIDDEN', message: 'Sin acceso al listado.' } };
    }
    return { status: 200, data: [promotion] };
  }
  if (/\/promotions\/[^/]+$/.test(url) && method === 'patch') {
    const body =
      typeof config.data === 'string'
        ? (JSON.parse(config.data) as Record<string, unknown>)
        : ((config.data as Record<string, unknown>) ?? {});
    return { status: 200, data: { ...promotion, ...body } };
  }
  if (url.endsWith('/discount-codes') && method === 'get') {
    return { status: 200, data: [] };
  }
  if (url.endsWith('/spaces') && method === 'get') {
    return { status: 200, data: [] };
  }
  return { status: 404, data: { code: 'NOT_FOUND' } };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PromocionesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function lastPatch(): Record<string, unknown> {
  const write = [...transport.requests]
    .reverse()
    .find((request) => (request.method ?? '').toLowerCase() === 'patch');
  const data = write?.data;
  return typeof data === 'string'
    ? (JSON.parse(data) as Record<string, unknown>)
    : ((data as Record<string, unknown>) ?? {});
}

/** La ficha de la sede se resuelve a mano: llega cuando la prueba quiere. */
function deferDetail() {
  let release!: () => void;
  const gate = new Promise<void>((done) => {
    release = done;
  });
  venueDetail.deferred = gate.then(() => ({
    status: 200,
    data: { id: 'est-1', name: 'Sede Norte', timezone: venueDetail.timezone },
  }));
  venueDetail.resolve = release;
}

beforeEach(() => {
  // Fecha fija (solo `Date`, no los temporizadores): hoy es el 18 de diciembre
  // en Auckland, antes del cierre del 20 que la prueba compara.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-18T00:00:00.000Z'));
  toast.success.mockReset();
  toast.error.mockReset();
  venueDetail.mode = 'pending';
  venueDetail.timezone = 'Pacific/Auckland';
  venueDetail.deferred = null;
  venueDetail.resolve = null;
  listFails.value = false;
  transport = installTransport(handler);
});

afterEach(() => {
  cleanup();
  transport.restore();
  vi.useRealTimers();
});

describe('PromocionesPage · zona real de la sede', () => {
  it('espera la zona real y precarga la vigencia en su reloj', async () => {
    deferDetail();
    renderPage();
    await screen.findByText('Noche de fútbol');

    fireEvent.click(screen.getByRole('button', { name: 'Editar Noche de fútbol' }));

    // Sin la zona no hay borrador: el formulario sigue vacío y lo avisa.
    expect(screen.getByText(/para precargar la vigencia/)).toBeTruthy();
    expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe('');

    venueDetail.mode = 'ready';
    await act(async () => {
      venueDetail.resolve?.();
    });

    await waitFor(() =>
      expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe(
        'Noche de fútbol',
      ),
    );
    // El día es el de la sede: 2026-12-20 en Auckland, no el 19 de Bogotá.
    expect((screen.getByLabelText(/^Fecha de fin/) as HTMLInputElement).value).toBe(
      '2026-12-20',
    );
    expect((screen.getByLabelText(/^Fecha de inicio/) as HTMLInputElement).value).toBe(
      '2026-12-01',
    );

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Noche de fútbol 2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    // Solo el nombre viaja: la vigencia no se mueve de zona.
    expect(lastPatch()).toEqual({ name: 'Noche de fútbol 2' });
  });

  it('corrige la vigencia del detalle cuando la zona llega después', async () => {
    deferDetail();
    renderPage();
    await screen.findByText('Noche de fútbol');

    fireEvent.click(screen.getByRole('button', { name: 'Ver Noche de fútbol' }));
    const dialog = screen.getByRole('dialog');
    const validity = within(dialog).getByLabelText('Actualizar vigencia') as HTMLInputElement;

    venueDetail.mode = 'ready';
    await act(async () => {
      venueDetail.resolve?.();
    });

    // El cierre es el 20 en Auckland; con la zona provisional se veía el 19.
    await waitFor(() => expect(validity.value).toBe('2026-12-20'));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar vigencia' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(lastPatch()).toEqual({ endsAt: '2026-12-20T10:59:59.999Z' });
  });

  it('reintenta el listado cuando la lectura de promociones falla', async () => {
    venueDetail.mode = 'ready';
    listFails.value = true;
    renderPage();

    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    expect(screen.queryByText('Noche de fútbol')).toBeNull();

    listFails.value = false;
    fireEvent.click(retry);

    expect(await screen.findByText('Noche de fútbol')).toBeTruthy();
  });

  it('reintenta la lectura de la sede y entonces habilita la edición', async () => {
    venueDetail.mode = 'missing';
    renderPage();
    await screen.findByText('Noche de fútbol');

    expect(
      await screen.findByText(/No se pudo leer la zona horaria de la sede/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    venueDetail.mode = 'ready';
    await waitFor(() =>
      expect(screen.queryByText(/No se pudo leer la zona horaria/)).toBeNull(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Editar Noche de fútbol' }));
    await waitFor(() =>
      expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe(
        'Noche de fútbol',
      ),
    );
    expect((screen.getByLabelText(/^Fecha de fin/) as HTMLInputElement).value).toBe(
      '2026-12-20',
    );
  });

  it('no pisa el borrador escrito a mano cuando la zona llega después', async () => {
    deferDetail();
    renderPage();
    await screen.findByText('Noche de fútbol');

    fireEvent.click(screen.getByRole('button', { name: 'Editar Noche de fútbol' }));
    expect(screen.getByText(/para precargar la vigencia/)).toBeTruthy();

    // Sin esperar la zona, la persona empieza a redactar una promoción nueva.
    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Promo escrita a mano' },
    });
    expect(screen.queryByText(/para precargar la vigencia/)).toBeNull();

    venueDetail.mode = 'ready';
    await act(async () => {
      venueDetail.resolve?.();
    });
    // La zona ya llegó: la edición diferida quedó cancelada por el tecleo.
    await waitFor(() =>
      expect(screen.queryByText(/Cargando la zona horaria/)).toBeNull(),
    );

    expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe(
      'Promo escrita a mano',
    );
    expect(screen.getByRole('button', { name: 'Publicar promoción' })).toBeTruthy();
  });
});
