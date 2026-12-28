/** @vitest-environment jsdom */
import {
  sampleData,
  promotionNorte,
  promotionSur,
  makeHttp200Response,
  makeHttp200Items,
  makeNotFoundError,
  mockSelectEstablishment,
  makeInput,
  makeInput2,
  makeForbiddenError,
  makeInput3,
  makeHttp201Response,
  makeInput4,
  mockSelectEstablishment2,
  makeInput5,
  makeHttp201Response2,
  makeInput6,
  makeInput7,
  makeInput8,
  makeInput9,
  makeInput10,
  makeHttp201Id,
  makeInput11,
  makeHttp201Id2,
  makeForbiddenError2,
  makeVenue,
  makeInput12,
  makeInput13,
  makeInput14,
  makeHttp201Id3,
  makeInput15,
  makeInput16,
  makeHttp201Id4,
  makeVenue2,
} from './mocks/venueRace.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { discountKeys } from '../../../src/api/discounts';
import { newsKeys } from '../../../src/api/news';
import { installTransport, type TransportReply } from '../../api/mocks/testTransport.mock';
import { selectEstablishment } from '../../../src/dashboard/activeVenue';
import { CodigosPage } from '../../../src/pages/dashboard/CodigosPage';
import { NoticiasPage } from '../../../src/pages/dashboard/NoticiasPage';
import { PromocionesPage } from '../../../src/pages/dashboard/PromocionesPage';

/**
 * Respuestas diferidas al cambiar de sede.
 *
 * Un guardado lanzado en la sede A puede responder cuando el dueño ya escribe
 * en la sede B. Al llegar debe invalidar la sede de origen (su listado cambió
 * en la API) sin borrar el borrador, el detalle ni los errores de la sede que
 * ahora se ve.
 */

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('../../../src/components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => null,
}));
vi.mock('../../../src/components/ToastProvider', () => ({
  useToast: () => toast,
}));
vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: () => true,
    permissions: {},
    membershipStatus: initialStateData.status,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    snapshot: null,
  }),
}));
vi.mock('../../../src/auth/useCapabilities', () => ({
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
vi.mock('../../../src/dashboard/useOwnerCourts', () => ({
  useOwnerCourts: () => ({
    venues: [
      { id: initialStateData.estId, name: initialStateData.name },
      { id: initialStateData.estId2, name: initialStateData.name3 },
    ],
    pendingEstablishments: false,
    spaces: [],
    bookingsToday: [],
    courtsById: new Map(),
  }),
}));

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
    return { status: 200, data: { id: detail[1], name: detail[1], timezone: sampleData.timezone } };
  }
  if (url.endsWith('/promotions') && method === 'get') {
    return { status: 200, data: url.includes('est-2') ? [promotionSur] : [promotionNorte] };
  }
  if (url.endsWith('/discount-codes') && method === 'get') {
    return makeHttp200Response();
  }
  if (url.endsWith('/spaces') && method === 'get') {
    return makeHttp200Response();
  }
  if (url.endsWith('/news') && method === 'get') {
    return makeHttp200Items();
  }
  if ((method === 'post' || method === 'patch') && inFlight.post) {
    return inFlight.post.promise;
  }
  return makeNotFoundError();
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
  selectEstablishment(mockSelectEstablishment);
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
    fireEvent.change(description, makeInput());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() =>
      expect(transport.requests.some((r) => r.method?.toLowerCase() === 'patch')).toBe(true),
    );
    fireEvent.change(description, makeInput2());
    inFlight.post.release(makeForbiddenError());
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
    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput3());
    fireEvent.click(screen.getByRole('button', { name: 'Publicar promoción' }));
    await waitFor(() => expect(posted()).toBe(true));
    fireEvent.click(edit);
    await screen.findByDisplayValue('Promo Norte');
    await act(async () => {
      inFlight.post?.release(makeHttp201Response());
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe('Promo Norte');
  });

  it('no borra el borrador nuevo y sigue invalidando la sede de origen', async () => {
    inFlight.post = defer();
    const client = renderPage(<PromocionesPage />);
    await screen.findByText('Promo Norte');

    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput4());
    fireEvent.click(screen.getByRole('button', { name: 'Publicar promoción' }));
    await waitFor(() => expect(posted()).toBe(true));

    act(() => selectEstablishment(mockSelectEstablishment2));
    await screen.findByText('Promo Sur');
    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput5());

    await act(async () => {
      inFlight.post?.release(makeHttp201Response2());
    });

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    // El borrador escrito en la sede nueva sobrevive a la respuesta de la vieja.
    expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe(
      'Borrador de la Sur',
    );
    // La sede A ya cambió en la API: su caché queda marcada para refrescar.
    expect(client.getQueryState(discountKeys.promotions(mockSelectEstablishment))?.isInvalidated).toBe(
      true,
    );
  });
});

describe('CodigosPage · respuesta diferida al cambiar de sede', () => {
  it('avisa del rechazo del código y conserva el nuevo porcentaje', async () => {
    inFlight.post = defer();
    renderPage(<CodigosPage />);
    fireEvent.change(await screen.findByLabelText(/^Código promocional/), makeInput6());
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));
    await waitFor(() => expect(posted()).toBe(true));
    const percentage = screen.getByLabelText(/^Porcentaje de descuento/) as HTMLInputElement;
    fireEvent.change(percentage, makeInput7());
    inFlight.post.release(makeForbiddenError());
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
    fireEvent.change(field(), makeInput8());
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));
    await waitFor(() => expect(posted()).toBe(true));
    act(() => selectEstablishment(mockSelectEstablishment2));
    await waitFor(() => expect(field().value).toBe(''));
    fireEvent.change(field(), makeInput9());
    act(() => selectEstablishment(mockSelectEstablishment));
    await waitFor(() => expect(field().value).toBe(''));
    fireEvent.change(field(), makeInput10());
    await act(async () => {
      inFlight.post?.release(makeHttp201Id());
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(field().value).toBe('NORTE30');
  });

  it('no borra el borrador nuevo al crear el código de la sede anterior', async () => {
    inFlight.post = defer();
    const client = renderPage(<CodigosPage />);
    await screen.findByLabelText(/^Código promocional/);

    fireEvent.change(screen.getByLabelText(/^Código promocional/), makeInput6());
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));
    await waitFor(() => expect(posted()).toBe(true));

    act(() => selectEstablishment(mockSelectEstablishment2));
    await waitFor(() => expect(transport.requests.some((request) => request.url?.includes('/establishments/est-2'))).toBe(true));
    fireEvent.change(screen.getByLabelText(/^Código promocional/), makeInput11());

    await act(async () => {
      inFlight.post?.release(makeHttp201Id2());
    });

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect((screen.getByLabelText(/^Código promocional/) as HTMLInputElement).value).toBe(
      'SUR20',
    );
    expect(client.getQueryState(discountKeys.codes(mockSelectEstablishment))?.isInvalidated).toBe(true);
  });

  it('no pinta en la sede nueva el error del código de la sede anterior', async () => {
    inFlight.post = defer();
    renderPage(<CodigosPage />);
    await screen.findByLabelText(/^Código promocional/);

    fireEvent.change(screen.getByLabelText(/^Código promocional/), makeInput6());
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));
    await waitFor(() => expect(posted()).toBe(true));

    act(() => selectEstablishment(mockSelectEstablishment2));
    fireEvent.change(screen.getByLabelText(/^Código promocional/), makeInput11());

    await act(async () => {
      inFlight.post?.release(makeForbiddenError2());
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
    const summary = newsKeys.venue(mockSelectEstablishment, makeVenue());
    const other = newsKeys.venue(mockSelectEstablishment2, makeVenue());
    client.setQueryData(summary, []);
    client.setQueryData(other, []);
    fireEvent.change(title, makeInput12());
    fireEvent.change(screen.getByLabelText(/^Contenido/), makeInput13());
    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));
    await waitFor(() => expect(posted()).toBe(true));
    fireEvent.change(title, makeInput14());
    await act(async () => {
      inFlight.post?.release(makeHttp201Id3());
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

    fireEvent.change(screen.getByLabelText(/^Título/), makeInput15());
    fireEvent.change(screen.getByLabelText(/^Contenido/), makeInput16());
    const form = screen.getByLabelText(/^Título/).closest('form') as HTMLFormElement;
    fireEvent.click(within(form).getByRole('button', { name: 'Publicar noticia' }));
    await waitFor(() => expect(posted()).toBe(true));

    act(() => selectEstablishment(mockSelectEstablishment2));
    fireEvent.change(screen.getByLabelText(/^Título/), makeInput5());

    await act(async () => {
      inFlight.post?.release(makeHttp201Id4());
    });

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect((screen.getByLabelText(/^Título/) as HTMLInputElement).value).toBe(
      'Borrador de la Sur',
    );
    expect(
      client.getQueryState(newsKeys.venue(mockSelectEstablishment, makeVenue2()))?.isInvalidated,
    ).toBe(true);
  });
});
