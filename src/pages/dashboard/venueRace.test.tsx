/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { discountKeys } from '../../api/discounts';
import { newsKeys } from '../../api/news';
import { installTransport, type TransportReply } from '../../api/testTransport';
import { selectEstablishment } from '../../dashboard/activeVenue';
import { CodigosPage } from './CodigosPage';
import { NoticiasPage } from './NoticiasPage';
import { PromocionesPage } from './PromocionesPage';

/**
 * Respuestas diferidas al cambiar de sede.
 *
 * Un guardado lanzado en la sede A puede responder cuando el dueño ya escribe
 * en la sede B. Al llegar debe invalidar la sede de origen (su listado cambió
 * en la API) sin borrar el borrador, el detalle ni los errores de la sede que
 * ahora se ve.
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
vi.mock('../../auth/useCapabilities', () => ({
  useCapabilities: () => ({
    context: null,
    snapshot: null,
    capabilities: [],
    hasCapability: () => true,
    requireCapability: () => true,
    unverified: false,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('../../dashboard/useOwnerCourts', () => ({
  useOwnerCourts: () => ({
    venues: [
      { id: 'est-1', name: 'Sede Norte' },
      { id: 'est-2', name: 'Sede Sur' },
    ],
    pendingEstablishments: false,
    spaces: [],
    bookingsToday: [],
    courtsById: new Map(),
  }),
}));

const promotionNorte = {
  id: 'promo-norte',
  establishmentId: 'est-1',
  name: 'Promo Norte',
  description: '',
  active: true,
  startsAt: '2026-12-01T05:00:00.000Z',
  endsAt: '2026-12-31T04:59:59.999Z',
  space: null,
  discountCode: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

const promotionSur = { ...promotionNorte, id: 'promo-sur', establishmentId: 'est-2', name: 'Promo Sur' };

type Deferred = {
  promise: Promise<TransportReply>;
  release: (reply: TransportReply) => void;
};

function defer(): Deferred {
  let release!: (reply: TransportReply) => void;
  const promise = new Promise<TransportReply>((done) => {
    release = done;
  });
  return { promise, release };
}

/** Escritura en vuelo: la prueba decide cuándo responde. */
const inFlight = { post: null as Deferred | null };

function handler(config: { url?: string; method?: string }): TransportReply | Promise<TransportReply> {
  const url = config.url ?? '';
  const method = (config.method ?? 'get').toLowerCase();

  const detail = url.match(/^\/establishments\/(est-[12])$/);
  if (detail && method === 'get') {
    return { status: 200, data: { id: detail[1], name: detail[1], timezone: 'America/Bogota' } };
  }
  if (url.endsWith('/promotions') && method === 'get') {
    return { status: 200, data: url.includes('est-2') ? [promotionSur] : [promotionNorte] };
  }
  if (url.endsWith('/discount-codes') && method === 'get') {
    return { status: 200, data: [] };
  }
  if (url.endsWith('/spaces') && method === 'get') {
    return { status: 200, data: [] };
  }
  if (url.endsWith('/news') && method === 'get') {
    return { status: 200, data: { items: [], nextCursor: null, hasMore: false } };
  }
  if ((method === 'post' || method === 'patch') && inFlight.post) {
    return inFlight.post.promise;
  }
  return { status: 404, data: { code: 'NOT_FOUND' } };
}

function renderPage(page: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{page}</MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

function posted(): boolean {
  return transport.requests.some((request) => (request.method ?? '').toLowerCase() === 'post');
}

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  toast.success.mockReset();
  toast.error.mockReset();
  inFlight.post = null;
  selectEstablishment('est-1');
  transport = installTransport(handler);
});

afterEach(() => {
  cleanup();
  transport.restore();
});

describe('PromocionesPage · respuesta diferida al cambiar de sede', () => {
  it('avisa del rechazo de la promoción y conserva la descripción posterior', async () => {
    inFlight.post = defer();
    renderPage(<PromocionesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Promo Norte' }));
    await screen.findByDisplayValue('Promo Norte');
    const description = screen.getByLabelText(/^Descripción/) as HTMLTextAreaElement;
    fireEvent.change(description, { target: { value: 'Enviada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() =>
      expect(transport.requests.some((r) => r.method?.toLowerCase() === 'patch')).toBe(true),
    );
    fireEvent.change(description, { target: { value: 'Nueva edición' } });
    inFlight.post.release({ status: 403, data: { code: 'FORBIDDEN' } });
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith({
        title: 'No se guardó la promoción enviada',
        message: expect.stringMatching(/no tiene permiso/i),
      }),
    );
    expect(description.value).toBe('Nueva edición');
    expect(description.getAttribute('aria-invalid')).toBeNull();
  });

  it('mantiene la edición abierta mientras se confirma otra promoción de la misma sede', async () => {
    inFlight.post = defer();
    renderPage(<PromocionesPage />);
    const edit = await screen.findByRole('button', { name: 'Editar Promo Norte' });
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Promo nueva' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar promoción' }));
    await waitFor(() => expect(posted()).toBe(true));
    fireEvent.click(edit);
    await screen.findByDisplayValue('Promo Norte');
    await act(async () => {
      inFlight.post?.release({
        status: 201,
        data: { ...promotionNorte, id: 'otra', name: 'Promo nueva' },
      });
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe('Promo Norte');
  });

  it('no borra el borrador nuevo y sigue invalidando la sede de origen', async () => {
    inFlight.post = defer();
    const client = renderPage(<PromocionesPage />);
    await screen.findByText('Promo Norte');

    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Promo A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar promoción' }));
    await waitFor(() => expect(posted()).toBe(true));

    act(() => selectEstablishment('est-2'));
    await screen.findByText('Promo Sur');
    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Borrador de la Sur' },
    });

    await act(async () => {
      inFlight.post?.release({
        status: 201,
        data: { ...promotionNorte, id: 'promo-a', name: 'Promo A' },
      });
    });

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    // El borrador escrito en la sede nueva sobrevive a la respuesta de la vieja.
    expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe(
      'Borrador de la Sur',
    );
    // La sede A ya cambió en la API: su caché queda marcada para refrescar.
    expect(client.getQueryState(discountKeys.promotions('est-1'))?.isInvalidated).toBe(
      true,
    );
  });
});

describe('CodigosPage · respuesta diferida al cambiar de sede', () => {
  it('avisa del rechazo del código y conserva el nuevo porcentaje', async () => {
    inFlight.post = defer();
    renderPage(<CodigosPage />);
    fireEvent.change(await screen.findByLabelText(/^Código promocional/), {
      target: { value: 'VERANO10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));
    await waitFor(() => expect(posted()).toBe(true));
    const percentage = screen.getByLabelText(/^Porcentaje de descuento/) as HTMLInputElement;
    fireEvent.change(percentage, { target: { value: '32' } });
    inFlight.post.release({ status: 403, data: { code: 'FORBIDDEN' } });
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith({
        title: 'No se creó el código enviado',
        message: expect.stringMatching(/no tiene permiso/i),
      }),
    );
    expect(percentage.value).toBe('32');
    expect(percentage.getAttribute('aria-invalid')).toBeNull();
  });

  it('conserva el borrador creado al volver a la primera sede', async () => {
    inFlight.post = defer();
    renderPage(<CodigosPage />);
    const field = () => screen.getByLabelText(/^Código promocional/) as HTMLInputElement;
    await screen.findByLabelText(/^Código promocional/);
    fireEvent.change(field(), { target: { value: 'VERANO10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));
    await waitFor(() => expect(posted()).toBe(true));
    act(() => selectEstablishment('est-2'));
    await waitFor(() => expect(field().value).toBe(''));
    fireEvent.change(field(), { target: { value: 'SUR20' } });
    act(() => selectEstablishment('est-1'));
    await waitFor(() => expect(field().value).toBe(''));
    fireEvent.change(field(), { target: { value: 'NORTE30' } });
    await act(async () => {
      inFlight.post?.release({
        status: 201,
        data: {
          id: 'code-1', code: 'VERANO10', percentage: 10, active: true,
          validFrom: '2026-12-13T05:00:00.000Z', validUntil: '2027-01-12T04:59:59.999Z',
        },
      });
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(field().value).toBe('NORTE30');
  });

  it('no borra el borrador nuevo al crear el código de la sede anterior', async () => {
    inFlight.post = defer();
    const client = renderPage(<CodigosPage />);
    await screen.findByLabelText(/^Código promocional/);

    fireEvent.change(screen.getByLabelText(/^Código promocional/), {
      target: { value: 'VERANO10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));
    await waitFor(() => expect(posted()).toBe(true));

    act(() => selectEstablishment('est-2'));
    await waitFor(() => expect(transport.requests.some((request) => request.url?.includes('/establishments/est-2'))).toBe(true));
    fireEvent.change(screen.getByLabelText(/^Código promocional/), {
      target: { value: 'SUR20' },
    });

    await act(async () => {
      inFlight.post?.release({
        status: 201,
        data: {
          id: 'code-1',
          code: 'VERANO10',
          percentage: 10,
          validFrom: '2026-12-13T05:00:00.000Z',
          validUntil: '2027-01-12T04:59:59.999Z',
          active: true,
        },
      });
    });

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect((screen.getByLabelText(/^Código promocional/) as HTMLInputElement).value).toBe(
      'SUR20',
    );
    expect(client.getQueryState(discountKeys.codes('est-1'))?.isInvalidated).toBe(true);
  });

  it('no pinta en la sede nueva el error del código de la sede anterior', async () => {
    inFlight.post = defer();
    renderPage(<CodigosPage />);
    await screen.findByLabelText(/^Código promocional/);

    fireEvent.change(screen.getByLabelText(/^Código promocional/), {
      target: { value: 'VERANO10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));
    await waitFor(() => expect(posted()).toBe(true));

    act(() => selectEstablishment('est-2'));
    fireEvent.change(screen.getByLabelText(/^Código promocional/), {
      target: { value: 'SUR20' },
    });

    await act(async () => {
      inFlight.post?.release({
        status: 403,
        data: { code: 'FORBIDDEN', message: 'Sin permiso en la sede Norte.' },
      });
    });

    await waitFor(() =>
      expect((screen.getByLabelText(/^Código promocional/) as HTMLInputElement).value).toBe(
        'SUR20',
      ),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('NoticiasPage · respuesta diferida al cambiar de sede', () => {
  it('invalida también el resumen del panel y conserva lo escrito durante el envío', async () => {
    inFlight.post = defer();
    const client = renderPage(<NoticiasPage />);
    const title = await screen.findByLabelText(/^Título/) as HTMLInputElement;
    const summary = newsKeys.venue('est-1', { limit: 3 });
    const other = newsKeys.venue('est-2', { limit: 3 });
    client.setQueryData(summary, []);
    client.setQueryData(other, []);
    fireEvent.change(title, { target: { value: 'Cancha nueva' } });
    fireEvent.change(screen.getByLabelText(/^Contenido/), { target: { value: 'Ya está lista.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));
    await waitFor(() => expect(posted()).toBe(true));
    fireEvent.change(title, { target: { value: 'Próxima jornada' } });
    await act(async () => {
      inFlight.post?.release({
        status: 201,
        data: {
          id: 'news-1', establishmentId: 'est-1', title: 'Cancha nueva',
          body: 'Ya está lista.', publishedAt: '2026-12-13T10:00:00.000Z', endsAt: null,
        },
      });
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(client.getQueryState(summary)?.isInvalidated).toBe(true);
    expect(client.getQueryState(other)?.isInvalidated).toBe(false);
    expect((screen.getByLabelText(/^Título/) as HTMLInputElement).value).toBe('Próxima jornada');
  });

  it('no borra el borrador nuevo e invalida el listado de la sede de origen', async () => {
    inFlight.post = defer();
    const client = renderPage(<NoticiasPage />);
    await screen.findByLabelText(/^Título/);

    fireEvent.change(screen.getByLabelText(/^Título/), {
      target: { value: 'Novedad de la Norte' },
    });
    fireEvent.change(screen.getByLabelText(/^Contenido/), {
      target: { value: 'Cancha nueva.' },
    });
    const form = screen.getByLabelText(/^Título/).closest('form') as HTMLFormElement;
    fireEvent.click(within(form).getByRole('button', { name: 'Publicar noticia' }));
    await waitFor(() => expect(posted()).toBe(true));

    act(() => selectEstablishment('est-2'));
    fireEvent.change(screen.getByLabelText(/^Título/), {
      target: { value: 'Borrador de la Sur' },
    });

    await act(async () => {
      inFlight.post?.release({
        status: 201,
        data: {
          id: 'news-1',
          establishmentId: 'est-1',
          title: 'Novedad de la Norte',
          body: 'Cancha nueva.',
          publishedAt: '2026-12-13T10:00:00.000Z',
          endsAt: null,
        },
      });
    });

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect((screen.getByLabelText(/^Título/) as HTMLInputElement).value).toBe(
      'Borrador de la Sur',
    );
    expect(
      client.getQueryState(newsKeys.venue('est-1', { limit: 50 }))?.isInvalidated,
    ).toBe(true);
  });
});
