/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewsItem } from '../../api/news';
import { installTransport, type TransportReply } from '../../api/testTransport';
import { NoticiasPage } from './NoticiasPage';

/**
 * Noticias generales de plataforma sin sede.
 *
 * Un Maestro publica en `POST /news` (noticia sin `establishmentId`) sin
 * depender del plan de una sede. La pantalla no puede exigir sede ni capacidad
 * para ese formulario.
 */

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const scope = vi.hoisted(() => ({ establishmentId: null as string | null }));
const plan = vi.hoisted(() => ({
  /** La relectura del plan falló: capacidades sin verificar. */
  unverified: false,
}));

vi.mock('../../components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => null,
}));
vi.mock('../../components/ToastProvider', () => ({
  useToast: () => toast,
}));
vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    establishmentId: scope.establishmentId,
    pendingEstablishments: false,
    venues: [],
    timeZone: 'America/Bogota',
    today: '2026-12-05',
  }),
}));
vi.mock('../../auth/useCapabilities', () => ({
  useCapabilities: () => ({
    context: null,
    snapshot: null,
    capabilities: [],
    // Sin sede no hay plan que acredite la capacidad de noticias de una sede;
    // con el refetch fallido tampoco hay plan verificado.
    hasCapability: () => false,
    requireCapability: () => false,
    unverified: plan.unverified,
    isLoading: false,
    error: plan.unverified ? new Error('capacidades no disponibles') : null,
    refetch: vi.fn(),
  }),
}));
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string, options?: { scope?: string }) =>
      code === 'news:create' && options?.scope === 'platform',
    permissions: { 'news:create': 'platform' },
    membershipStatus: null,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    snapshot: null,
  }),
}));

let transport: ReturnType<typeof installTransport>;

const generalNews: NewsItem = {
  id: 'news-general-1',
  establishmentId: null,
  title: 'Nueva temporada del portal',
  body: 'Arranca la temporada en todas las sedes.',
  publishedAt: '2026-12-01T10:00:00.000Z',
  endsAt: null,
};

const requests: string[] = [];

function handler(config: { url?: string; method?: string; data?: unknown }): TransportReply {
  const method = (config.method ?? 'get').toLowerCase();
  const url = config.url ?? '';
  requests.push(`${method} ${url}`);

  if (method === 'get' && url === '/news') {
    return { status: 200, data: { items: [generalNews], nextCursor: null, hasMore: false } };
  }
  if (method === 'post' && url === '/news') {
    const body = JSON.parse(String(config.data ?? '{}')) as {
      title?: string;
      body?: string;
    };
    return {
      status: 201,
      data: {
        id: 'news-general-2',
        establishmentId: null,
        title: body.title,
        body: body.body,
        publishedAt: '2026-12-13T10:00:00.000Z',
        endsAt: null,
      },
    };
  }
  return { status: 404, data: { code: 'NOT_FOUND' } };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <NoticiasPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  transport.restore();
});

beforeEach(() => {
  scope.establishmentId = null;
  plan.unverified = false;
  requests.length = 0;
  toast.success.mockReset();
  toast.error.mockReset();
  transport = installTransport(handler);
});

describe('NoticiasPage · noticias generales sin sede', () => {
  it('ofrece el formulario general a un Maestro sin sede', async () => {
    renderPage();

    expect(await screen.findByText('Nueva temporada del portal')).toBeTruthy();
    expect(screen.getByLabelText(/Título/)).toBeTruthy();
    expect(screen.getByLabelText(/Contenido/)).toBeTruthy();
    // No hay sede: ni lista de sede ni selector de alcance.
    expect(screen.queryByText('Noticias de esta sede')).toBeNull();
    expect(screen.queryByLabelText('Alcance')).toBeNull();
    expect(screen.queryByText('No administras una sede activa.')).toBeNull();
    expect(requests).toContain('get /news');
  });

  it('publica la noticia general sin sede contra POST /news', async () => {
    renderPage();
    await screen.findByText('Nueva temporada del portal');

    fireEvent.change(screen.getByLabelText(/Título/), {
      target: { value: 'Aviso de plataforma' },
    });
    fireEvent.change(screen.getByLabelText(/Contenido/), {
      target: { value: 'Texto para todo el portal' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    await waitFor(() => expect(requests).toContain('post /news'));
    expect(requests.some((entry) => entry.includes('/establishments/'))).toBe(false);
    const posted = transport.requests.find(
      (request) => request.method === 'post' && request.url === '/news',
    );
    expect(JSON.parse(String(posted?.data))).toMatchObject({
      title: 'Aviso de plataforma',
      body: 'Texto para todo el portal',
    });
    expect(toast.success).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('todo el portal') }),
    );
  });

  it('conserva el formulario general cuando el plan quedó sin verificar', async () => {
    scope.establishmentId = 'est-1';
    plan.unverified = true;
    renderPage();

    // La sede no tiene plan verificado: no se ofrece el formulario de sede ni
    // el selector de alcance, pero el permiso de plataforma basta para la
    // noticia general.
    expect(await screen.findByLabelText(/Título/)).toBeTruthy();
    expect(screen.queryByLabelText('Alcance')).toBeNull();

    fireEvent.change(screen.getByLabelText(/Título/), {
      target: { value: 'Aviso pese al plan' },
    });
    fireEvent.change(screen.getByLabelText(/Contenido/), {
      target: { value: 'La plataforma no depende del plan de la sede.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    await waitFor(() =>
      expect(
        transport.requests.some(
          (request) => request.method === 'post' && request.url === '/news',
        ),
      ).toBe(true),
    );
  });
});
