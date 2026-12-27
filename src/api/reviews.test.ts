import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request, requestForCurrentSession } = vi.hoisted(() => ({
  request: vi.fn(),
  requestForCurrentSession: vi.fn(),
}));

vi.mock('./client', () => ({ request, requestForCurrentSession }));

import {
  fetchMyVenueReview,
  fetchVenueReviews,
  normalizeMyVenueReview,
  normalizeVenueReview,
  normalizeVenueReviewPage,
  saveVenueReview,
  VENUE_REVIEWS_PAGE_SIZE,
} from './reviews';

const REVIEW = {
  id: 'rev-1',
  rating: 5,
  comment: 'Excelente',
  authorName: 'Ana R.',
  createdAt: '2026-12-20T14:00:00.000Z',
  updatedAt: '2026-12-20T14:00:00.000Z',
};

describe('reviews API', () => {
  beforeEach(() => {
    request.mockReset();
    requestForCurrentSession.mockReset();
    request.mockResolvedValue({});
    requestForCurrentSession.mockResolvedValue({});
  });

  it('consulta la lista pública con limit y cursor', async () => {
    request.mockResolvedValue({
      items: [REVIEW],
      nextCursor: 'abc',
      hasMore: true,
      ratingAverage: 4.5,
      ratingCount: 2,
    });

    const page = await fetchVenueReviews('sede-norte', { cursor: 'abc' });

    expect(request).toHaveBeenCalledWith(
      '/public/establishments/sede-norte/reviews',
      { params: { limit: VENUE_REVIEWS_PAGE_SIZE, cursor: 'abc' } },
    );
    expect(page).toEqual({
      items: [REVIEW],
      nextCursor: 'abc',
      hasMore: true,
      ratingAverage: 4.5,
      ratingCount: 2,
    });
  });

  it('sin cursor solo envía el límite por defecto', async () => {
    await fetchVenueReviews('sede-norte');

    expect(request).toHaveBeenCalledWith(
      '/public/establishments/sede-norte/reviews',
      { params: { limit: VENUE_REVIEWS_PAGE_SIZE } },
    );
  });

  it('consulta y guarda la reseña propia con la sesión actual', async () => {
    await fetchMyVenueReview('est-1');
    expect(requestForCurrentSession).toHaveBeenCalledWith(
      '/me/establishments/est-1/review',
    );

    await saveVenueReview('est-1', { rating: 4, comment: '  Muy bien  ' });
    expect(requestForCurrentSession).toHaveBeenLastCalledWith(
      '/me/establishments/est-1/review',
      { method: 'PUT', data: { rating: 4, comment: 'Muy bien' } },
    );
  });

  it('un comentario vacío no se envía', async () => {
    await saveVenueReview('est-1', { rating: 3, comment: '   ' });

    expect(requestForCurrentSession).toHaveBeenCalledWith(
      '/me/establishments/est-1/review',
      { method: 'PUT', data: { rating: 3 } },
    );
  });

  it('normaliza la página y descarta reseñas sin estrellas válidas', () => {
    const page = normalizeVenueReviewPage({
      items: [REVIEW, { id: 'mal', rating: 9 }, { rating: 5 }],
      hasMore: true,
      ratingAverage: 4.26,
      ratingCount: 3.9,
    });

    expect(page.items).toEqual([REVIEW]);
    expect(page.ratingAverage).toBe(4.3);
    expect(page.ratingCount).toBe(3);
    expect(page.nextCursor).toBeNull();
  });

  it('una reseña sin nombre usa el nombre genérico y sin id se descarta', () => {
    expect(normalizeVenueReview({ ...REVIEW, authorName: '  ' })).toMatchObject(
      { authorName: 'Cliente de Global Sport' },
    );
    expect(normalizeVenueReview({ rating: 5 })).toBeNull();
    expect(normalizeVenueReview(null)).toBeNull();
  });

  it('normaliza el estado de la reseña propia', () => {
    expect(
      normalizeMyVenueReview({
        review: null,
        canReview: true,
        ratingAverage: null,
        ratingCount: 0,
      }),
    ).toEqual({
      review: null,
      canReview: true,
      ratingAverage: null,
      ratingCount: 0,
    });
    expect(normalizeMyVenueReview({})).toEqual({
      review: null,
      canReview: false,
      ratingAverage: null,
      ratingCount: 0,
    });
  });
});
