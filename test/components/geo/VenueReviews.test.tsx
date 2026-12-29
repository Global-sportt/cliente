/** @vitest-environment jsdom */
import {
  page,
  reviewSummary,
  venueIds,
  mockSlug,
  mockEstablishmentId,
  makeIneligibleReviewer,
  makePublishedReview,
  makeEmptyPage,
  makeEmptySummary,
  makeAuthenticatedState,
  makeEligibleReviewer,
  makeCommentWithSpaces,
  makeExistingReview,
  makeNewReviewer,
  makeSavedReview,
  makeEditedComment,
  makeComment,
  makeOversizedComment,
  makeNextCursor,
} from './mocks/VenueReviews.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VenueReviews } from '../../../src/components/geo/VenueReviews';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const api = vi.hoisted(() => ({
  fetchVenueReviews: vi.fn(),
  fetchMyVenueReview: vi.fn(),
  saveVenueReview: vi.fn(),
  auth: { state: null as null | { status: 'authenticated' } },
}));

vi.mock('../../../src/api/reviews', () => ({
  fetchVenueReviews: api.fetchVenueReviews,
  fetchMyVenueReview: api.fetchMyVenueReview,
  saveVenueReview: api.saveVenueReview,
  VENUE_REVIEWS_PAGE_SIZE: initialStateData.VENUE_REVIEWS_PAGE_SIZE,
}));

vi.mock('../../../src/auth/AuthProvider', () => ({
  useOptionalAuth: () => api.auth.state,
}));

function cachedVenueView() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  return (id: string) => (
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <VenueReviews key={id} slug={id} establishmentId={id} {...reviewSummary} />
      </QueryClientProvider>
    </MemoryRouter>
  );
}

function renderReviews(
  props: Partial<React.ComponentProps<typeof VenueReviews>> = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <VenueReviews
          slug={mockSlug}
          establishmentId={mockEstablishmentId}
          {...reviewSummary}
          {...props}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.auth.state = null;
  api.fetchVenueReviews.mockResolvedValue(page());
  api.fetchMyVenueReview.mockResolvedValue(makeIneligibleReviewer());
  api.saveVenueReview.mockResolvedValue(makePublishedReview());
});

afterEach(cleanup);

describe('VenueReviews', () => {
  it('sin sesión publica las reseñas y el promedio del servicio', async () => {
    renderReviews();

    expect(await screen.findByText('Canchas impecables')).toBeTruthy();
    expect(screen.getByText('Ana R.')).toBeTruthy();
    expect(
      screen.getAllByRole('img', { name: '4.5 de 5 estrellas, 2 reseñas' })
        .length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Inicia sesión/)).toBeTruthy();
    expect(api.fetchMyVenueReview).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Publicar reseña' })).toBeNull();
  });

  it('sin reseñas lo dice y no inventa estrellas', async () => {
    api.fetchVenueReviews.mockResolvedValue(
      page(makeEmptyPage()),
    );

    renderReviews(makeEmptySummary());

    expect(
      await screen.findByText('Esta sede todavía no tiene reseñas.'),
    ).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('con sesión pero sin reserva completada no ofrece el formulario', async () => {
    api.auth.state = makeAuthenticatedState();

    renderReviews();

    expect(
      await screen.findByText(
        'Podrás calificar esta sede cuando completes una reserva en ella.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publicar reseña' })).toBeNull();
  });

  it('con reserva completada publica estrellas y comentario', async () => {
    api.auth.state = makeAuthenticatedState();
    api.fetchMyVenueReview.mockResolvedValue(makeEligibleReviewer());

    renderReviews();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Calificar con 4 estrellas' }),
    );
    fireEvent.change(screen.getByPlaceholderText('Cuenta cómo te fue en esta sede'), makeCommentWithSpaces());
    fireEvent.click(screen.getByRole('button', { name: 'Publicar reseña' }));

    await waitFor(() =>
      expect(api.saveVenueReview).toHaveBeenCalledWith('est-1', {
        rating: 4,
        comment: '  Muy bien  ',
      }),
    );
    expect(
      await screen.findByText('¡Gracias! Tu reseña quedó publicada.'),
    ).toBeTruthy();
  });

  it('con reseña previa precarga las estrellas y permite actualizarla', async () => {
    api.auth.state = makeAuthenticatedState();
    api.fetchMyVenueReview.mockResolvedValue(makeExistingReview());

    renderReviews();

    expect(
      await screen.findByRole('button', { name: 'Actualizar reseña' }),
    ).toBeTruthy();
    const pressed = screen.getByRole('button', {
      name: 'Calificar con 4 estrellas',
    });
    expect(pressed.getAttribute('aria-pressed')).toBe('true');
    expect(
      (screen.getByPlaceholderText(
        'Cuenta cómo te fue en esta sede',
      ) as HTMLTextAreaElement).value,
    ).toBe('Muy bien');
  });

  it('no sobrescribe cambios posteriores al envío ni confirma un borrador distinto', async () => {
    api.auth.state = makeAuthenticatedState();
    api.fetchMyVenueReview.mockResolvedValue(makeNewReviewer());
    let complete!: () => void;
    api.saveVenueReview.mockImplementationOnce(() => new Promise(resolve => {
      complete = () => resolve(makeSavedReview());
    }));
    renderReviews();
    fireEvent.click(await screen.findByRole('button', {name:'Calificar con 5 estrellas'}));
    fireEvent.click(screen.getByText('Publicar reseña'));
    await screen.findByText('Guardando…');
    fireEvent.change(screen.getByRole('textbox'), makeEditedComment());
    fireEvent.click(screen.getByRole('button', {name:'Calificar con 3 estrellas'}));
    complete();
    await screen.findByText('Actualizar reseña');
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Edición posterior');
    expect(screen.getByRole('button',{name:'Calificar con 3 estrellas'}).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText(/quedó publicada/)).toBeNull();
    expect(api.saveVenueReview).toHaveBeenCalledTimes(1);
  });

  it('reinicia el borrador y la confirmación entre dos sedes en caché', async () => {
    api.auth.state = makeAuthenticatedState();
    api.fetchMyVenueReview.mockResolvedValue(makeNewReviewer());
    const view = cachedVenueView();
    const {rerender} = render(view(venueIds.south));
    await screen.findByRole('textbox');
    rerender(view(venueIds.north));
    fireEvent.click(await screen.findByRole('button',{name:'Calificar con 4 estrellas'}));
    fireEvent.change(screen.getByRole('textbox'),makeComment());
    fireEvent.click(screen.getByText('Publicar reseña'));
    await screen.findByText(/quedó publicada/);
    rerender(view(venueIds.south));
    expect(screen.queryByText(/quedó publicada/)).toBeNull();
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('');
    expect((screen.getByText('Publicar reseña') as HTMLButtonElement).disabled).toBe(true);
    expect(api.saveVenueReview).toHaveBeenCalledTimes(1);
  });

  it('bloquea otro envío en la misma sede al volver durante un guardado', async () => {
    api.auth.state = makeAuthenticatedState();
    api.fetchMyVenueReview.mockResolvedValue(makeNewReviewer());
    let finish!: () => void;
    api.saveVenueReview.mockImplementationOnce(() => new Promise(resolve => {
      finish = () => resolve(makePublishedReview());
    }));
    const view = cachedVenueView();
    const { rerender } = render(view(venueIds.north));
    fireEvent.click(await screen.findByRole('button', { name: 'Calificar con 4 estrellas' }));
    fireEvent.change(screen.getByRole('textbox'), makeComment());
    fireEvent.click(screen.getByText('Publicar reseña'));
    await screen.findByText('Guardando…');

    rerender(view(venueIds.south));
    fireEvent.click(await screen.findByRole('button', { name: 'Calificar con 4 estrellas' }));
    expect((screen.getByText('Publicar reseña') as HTMLButtonElement).disabled).toBe(false);

    rerender(view(venueIds.north));
    fireEvent.click(await screen.findByRole('button', { name: 'Calificar con 3 estrellas' }));
    fireEvent.change(screen.getByRole('textbox'), makeEditedComment());
    const saving = screen.getByText('Guardando…') as HTMLButtonElement;
    expect(saving.disabled).toBe(true);
    fireEvent.click(saving);
    expect(api.saveVenueReview).toHaveBeenCalledTimes(1);

    finish();
    const update = await screen.findByText('Actualizar reseña') as HTMLButtonElement;
    expect(update.disabled).toBe(false);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Edición posterior');
    fireEvent.click(update);
    await waitFor(() => expect(api.saveVenueReview).toHaveBeenCalledTimes(2));
    expect(api.saveVenueReview).toHaveBeenLastCalledWith(venueIds.north, {
      rating: 3,
      comment: 'Edición posterior',
    });
  });

  it('muestra el límite junto al comentario y evita publicar si se supera', async () => {
    api.auth.state = makeAuthenticatedState();
    api.fetchMyVenueReview.mockResolvedValue(makeNewReviewer());
    renderReviews();
    fireEvent.click(await screen.findByRole('button', { name: 'Calificar con 4 estrellas' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: makeOversizedComment() } });
    fireEvent.click(screen.getByText('Publicar reseña'));
    await screen.findByText(/no puede superar los 1000 caracteres/);
    expect(api.saveVenueReview).not.toHaveBeenCalled();
  });

  it('pide la página siguiente con el cursor del servicio', async () => {
    api.fetchVenueReviews
      .mockResolvedValueOnce(page(makeNextCursor()))
      .mockResolvedValueOnce(page({ items: [] }));

    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Ver más reseñas' }));

    await waitFor(() =>
      expect(api.fetchVenueReviews).toHaveBeenLastCalledWith('sede-norte', {
        cursor: 'cursor-2',
        limit: 10,
      }),
    );
  });
});
