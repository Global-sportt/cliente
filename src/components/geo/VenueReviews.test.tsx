/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VenueReviews } from './VenueReviews';

const api = vi.hoisted(() => ({
  fetchVenueReviews: vi.fn(),
  fetchMyVenueReview: vi.fn(),
  saveVenueReview: vi.fn(),
  auth: { state: null as null | { status: 'authenticated' } },
}));

vi.mock('../../api/reviews', () => ({
  fetchVenueReviews: api.fetchVenueReviews,
  fetchMyVenueReview: api.fetchMyVenueReview,
  saveVenueReview: api.saveVenueReview,
  VENUE_REVIEWS_PAGE_SIZE: 10,
  VENUE_REVIEW_MAX_COMMENT: 1000,
}));

vi.mock('../../auth/AuthProvider', () => ({
  useOptionalAuth: () => api.auth.state,
}));

const REVIEW = {
  id: 'rev-1',
  rating: 5,
  comment: 'Canchas impecables',
  authorName: 'Ana R.',
  createdAt: '2026-12-20T14:00:00.000Z',
  updatedAt: '2026-12-20T14:00:00.000Z',
};

function page(overrides: Record<string, unknown> = {}) {
  return {
    items: [REVIEW],
    nextCursor: null,
    hasMore: false,
    ratingAverage: 4.5,
    ratingCount: 2,
    ...overrides,
  };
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
          slug="sede-norte"
          establishmentId="est-1"
          ratingAverage={4.5}
          ratingCount={2}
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
  api.fetchMyVenueReview.mockResolvedValue({
    review: null,
    canReview: false,
    ratingAverage: 4.5,
    ratingCount: 2,
  });
  api.saveVenueReview.mockResolvedValue({
    review: { ...REVIEW, rating: 4, comment: 'Muy bien' },
    canReview: true,
    ratingAverage: 4.6,
    ratingCount: 3,
  });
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
      page({ items: [], ratingAverage: null, ratingCount: 0 }),
    );

    renderReviews({ ratingAverage: null, ratingCount: 0 });

    expect(
      await screen.findByText('Esta sede todavía no tiene reseñas.'),
    ).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('con sesión pero sin reserva completada no ofrece el formulario', async () => {
    api.auth.state = { status: 'authenticated' };

    renderReviews();

    expect(
      await screen.findByText(
        'Podrás calificar esta sede cuando completes una reserva en ella.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publicar reseña' })).toBeNull();
  });

  it('con reserva completada publica estrellas y comentario', async () => {
    api.auth.state = { status: 'authenticated' };
    api.fetchMyVenueReview.mockResolvedValue({
      review: null,
      canReview: true,
      ratingAverage: 4.5,
      ratingCount: 2,
    });

    renderReviews();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Calificar con 4 estrellas' }),
    );
    fireEvent.change(screen.getByPlaceholderText('Cuenta cómo te fue en esta sede'), {
      target: { value: '  Muy bien  ' },
    });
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
    api.auth.state = { status: 'authenticated' };
    api.fetchMyVenueReview.mockResolvedValue({
      review: { ...REVIEW, rating: 4, comment: 'Muy bien' },
      canReview: true,
      ratingAverage: 4.5,
      ratingCount: 2,
    });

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
    api.auth.state = { status: 'authenticated' };
    api.fetchMyVenueReview.mockResolvedValue({review:null,canReview:true});
    let complete!: () => void;
    api.saveVenueReview.mockImplementationOnce(() => new Promise(resolve => {
      complete = () => resolve({review:REVIEW,canReview:true});
    }));
    renderReviews();
    fireEvent.click(await screen.findByRole('button', {name:'Calificar con 5 estrellas'}));
    fireEvent.click(screen.getByText('Publicar reseña'));
    await screen.findByText('Guardando…');
    fireEvent.change(screen.getByRole('textbox'), {target:{value:'Edición posterior'}});
    fireEvent.click(screen.getByRole('button', {name:'Calificar con 3 estrellas'}));
    complete();
    await screen.findByText('Actualizar reseña');
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Edición posterior');
    expect(screen.getByRole('button',{name:'Calificar con 3 estrellas'}).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText(/quedó publicada/)).toBeNull();
    expect(api.saveVenueReview).toHaveBeenCalledTimes(1);
  });

  it('reinicia el borrador y la confirmación entre dos sedes en caché', async () => {
    api.auth.state = { status: 'authenticated' };
    api.fetchMyVenueReview.mockResolvedValue({review:null,canReview:true});
    const client = new QueryClient({defaultOptions:{queries:{staleTime:Infinity}}});
    const view = (id:string) => (
      <MemoryRouter><QueryClientProvider client={client}>
        <VenueReviews slug={id} establishmentId={id} ratingAverage={null} ratingCount={0} />
      </QueryClientProvider></MemoryRouter>
    );
    const {rerender} = render(view('sur'));
    await screen.findByRole('textbox');
    rerender(view('norte'));
    fireEvent.click(await screen.findByRole('button',{name:'Calificar con 4 estrellas'}));
    fireEvent.change(screen.getByRole('textbox'),{target:{value:'Muy bien'}});
    fireEvent.click(screen.getByText('Publicar reseña'));
    await screen.findByText(/quedó publicada/);
    rerender(view('sur'));
    expect(screen.queryByText(/quedó publicada/)).toBeNull();
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('');
    expect((screen.getByText('Publicar reseña') as HTMLButtonElement).disabled).toBe(true);
    expect(api.saveVenueReview).toHaveBeenCalledTimes(1);
  });

  it('muestra el límite junto al comentario y evita publicar si se supera', async () => {
    api.auth.state = { status: 'authenticated' };
    api.fetchMyVenueReview.mockResolvedValue({ review: null, canReview: true });
    renderReviews();
    fireEvent.click(await screen.findByRole('button', { name: 'Calificar con 4 estrellas' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a'.repeat(1001) } });
    fireEvent.click(screen.getByText('Publicar reseña'));
    await screen.findByText(/no puede superar los 1000 caracteres/);
    expect(api.saveVenueReview).not.toHaveBeenCalled();
  });

  it('pide la página siguiente con el cursor del servicio', async () => {
    api.fetchVenueReviews
      .mockResolvedValueOnce(page({ hasMore: true, nextCursor: 'cursor-2' }))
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
