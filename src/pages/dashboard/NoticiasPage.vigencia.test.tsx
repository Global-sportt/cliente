/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewsItem } from '../../api/news';
import { installTransport, type TransportReply } from '../../api/testTransport';
import { NoticiasPage } from './NoticiasPage';

/**
 * La vigencia de una noticia se elige por día y se guarda como instante. El día
 * es el de la sede, no el del navegador: con el navegador en UTC el 20 de
 * diciembre de Bogotá termina el 21 a las 04:59:59.999Z.
 */

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const venue = vi.hoisted(() => ({
  establishmentId: 'est-1' as string | null,
  timeZone: 'America/Bogota' as string | null,
  /** Sin sede no hay plan que acredite publicar noticias de una sede. */
  canPublishVenue: true,
}));

vi.mock('../../components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => null,
}));
vi.mock('../../components/ToastProvider', () => ({
  useToast: () => toast,
}));
vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    establishmentId: venue.establishmentId,
    pendingEstablishments: false,
    venues: [],
    timeZone: venue.timeZone,
    today: '2026-12-05',
  }),
}));
vi.mock('../../auth/useCapabilities', () => ({
  useCapabilities: () => ({
    context: null,
    snapshot: null,
    capabilities: [],
    hasCapability: () => true,
    requireCapability: () => venue.canPublishVenue,
    unverified: false,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) => code === 'news:create',
    permissions: { 'news:create': 'tenant' },
    membershipStatus: 'active',
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    snapshot: null,
  }),
}));

let transport: ReturnType<typeof installTransport>;

const published: NewsItem[] = [];

function handler(config: { url?: string; method?: string; data?: unknown }): TransportReply {
  const method = (config.method ?? 'get').toLowerCase();
  const url = config.url ?? '';
  const body =
    typeof config.data === 'string'
      ? (JSON.parse(config.data) as Record<string, unknown>)
      : ((config.data as Record<string, unknown>) ?? {});

  if (method === 'get' && url.endsWith('/news')) {
    return { status: 200, data: { items: published, nextCursor: null, hasMore: false } };
  }
  if (method === 'post' && url.endsWith('/news')) {
    const created: NewsItem = {
      id: `news-${published.length + 1}`,
      establishmentId: url.includes('/establishments/') ? venue.establishmentId : null,
      title: String(body.title ?? ''),
      body: String(body.body ?? ''),
      publishedAt: '2026-12-12T10:00:00.000Z',
      endsAt: typeof body.endsAt === 'string' ? body.endsAt : null,
    };
    published.unshift(created);
    return { status: 201, data: created };
  }
  return { status: 404, data: { code: 'NOT_FOUND' } };
}

let client: QueryClient;

function renderPage() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <NoticiasPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function publishNews(endsAt: string) {
  fireEvent.change(screen.getByLabelText(/Título/), {
    target: { value: 'Aviso de temporada' },
  });
  fireEvent.change(screen.getByLabelText(/Contenido/), {
    target: { value: 'Cerramos el 20 de diciembre.' },
  });
  fireEvent.change(screen.getByLabelText(/Fecha de fin/), {
    target: { value: endsAt },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

  await waitFor(() =>
    expect(
      transport.requests.some(
        (request) => (request.method ?? '').toLowerCase() === 'post',
      ),
    ).toBe(true),
  );
  const posted = transport.requests.find(
    (request) => (request.method ?? '').toLowerCase() === 'post',
  );
  return {
    url: posted?.url ?? '',
    body:
      typeof posted?.data === 'string'
        ? (JSON.parse(posted.data) as Record<string, unknown>)
        : {},
  };
}

beforeEach(() => {
  published.length = 0;
  venue.establishmentId = 'est-1';
  venue.timeZone = 'America/Bogota';
  venue.canPublishVenue = true;
  toast.success.mockReset();
  toast.error.mockReset();
  transport = installTransport(handler);
});

afterEach(() => {
  cleanup();
  transport.restore();
});

describe('NoticiasPage · fin de vigencia en la zona de la sede', () => {
  it('cierra el día de la sede aunque el navegador esté en otra zona', async () => {
    renderPage();

    const post = await publishNews('2026-12-20');

    expect(post.url).toContain('/establishments/est-1/news');
    // 23:59:59 del 20 de diciembre en Bogotá es el 21 a las 04:59:59.999Z.
    expect(post.body.endsAt).toBe('2026-12-21T04:59:59.999Z');
    expect(toast.success).toHaveBeenCalled();
  });

  it('la noticia general sin sede se sigue publicando', async () => {
    venue.establishmentId = null;
    venue.timeZone = null;
    venue.canPublishVenue = false;
    renderPage();

    const post = await publishNews('2026-12-20');

    // Sin sede no hay zona que aplicar: se conserva el respaldo del navegador
    // y la publicación general sigue funcionando.
    expect(post.url).not.toContain('/establishments/');
    expect(typeof post.body.endsAt).toBe('string');
    expect(Number.isNaN(Date.parse(String(post.body.endsAt)))).toBe(false);
    expect(toast.success).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('todo el portal') }),
    );
  });
});
