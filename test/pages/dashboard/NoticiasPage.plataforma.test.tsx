/** @vitest-environment jsdom */
import {
  makeHttp200Items,
  mockId,
  mockPublishedAt,
  makeNotFoundError,
  makeTituloInput,
  makeContenidoInput,
  mockEstablishmentId,
  makeTituloInput2,
  makeContenidoInput2,
} from './mocks/NoticiasPage.plataforma.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installTransport, type TransportReply } from '../../api/mocks/testTransport.mock';
import { NoticiasPage } from '../../../src/pages/dashboard/NoticiasPage';

/**
 * Noticias generales de plataforma sin sede.
 *
 * Un Maestro publica en `POST /news` (noticia sin `establishmentId`) sin
 * depender del plan de una sede. La pantalla no puede exigir sede ni capacidad
 * para ese formulario.
 */

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const scope = vi.hoisted(() => ({ establishmentId: null as string | null }));
const plan = vi.hoisted(() => ({
  /** La relectura del plan falló: capacidades sin verificar. */
  unverified: false,
}));

vi.mock('../../../src/components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => null,
}));
vi.mock('../../../src/components/ToastProvider', () => ({
  useToast: () => toast,
}));
vi.mock('../../../src/dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    establishmentId: scope.establishmentId,
    pendingEstablishments: false,
    venues: [],
    timeZone: initialStateData.timeZone,
    today: initialStateData.today2,
  }),
}));
vi.mock('../../../src/auth/useCapabilities', () => ({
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
vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string, options?: { scope?: string }) =>
      code === 'news:create' && options?.scope === 'platform',
    permissions: { 'news:create': initialStateData.newsCreate },
    membershipStatus: null,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    snapshot: null,
  }),
}));

let transport: ReturnType<typeof installTransport>;

const requests: string[] = [];

function handler(config: { url?: string; method?: string; data?: unknown }): TransportReply {
  const method = (config.method ?? 'get').toLowerCase();
  const url = config.url ?? '';
  requests.push(`${method} ${url}`);

  if (method === 'get' && url === '/news') {
    return makeHttp200Items();
  }
  if (method === 'post' && url === '/news') {
    const body = JSON.parse(String(config.data ?? '{}')) as {
      title?: string;
      body?: string;
    };
    return {
      status: 201,
      data: {
        id: mockId,
        establishmentId: null,
        title: body.title,
        body: body.body,
        publishedAt: mockPublishedAt,
        endsAt: null,
      },
    };
  }
  return makeNotFoundError();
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

    fireEvent.change(screen.getByLabelText(/Título/), makeTituloInput());
    fireEvent.change(screen.getByLabelText(/Contenido/), makeContenidoInput());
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
    scope.establishmentId = mockEstablishmentId;
    plan.unverified = true;
    renderPage();

    // La sede no tiene plan verificado: no se ofrece el formulario de sede ni
    // el selector de alcance, pero el permiso de plataforma basta para la
    // noticia general.
    expect(await screen.findByLabelText(/Título/)).toBeTruthy();
    expect(screen.queryByLabelText('Alcance')).toBeNull();

    fireEvent.change(screen.getByLabelText(/Título/), makeTituloInput2());
    fireEvent.change(screen.getByLabelText(/Contenido/), makeContenidoInput2());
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
