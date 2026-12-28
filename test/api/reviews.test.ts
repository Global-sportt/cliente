import {
  REVIEW,
  makeReviewList,
  mockVenueSlug,
  makeCursorParams,
  mockEstablishmentId,
  makeReviewWithSpaces,
  makeBlankComment,
  makeInvalidReviewsPage,
  makeAnonymousReview,
  makeReviewWithoutId,
  makeEligibleReviewer,
} from './mocks/reviews.mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request, requestForCurrentSession } = vi.hoisted(() => ({
  request: vi.fn(),
  requestForCurrentSession: vi.fn(),
}));

vi.mock('../../src/api/client', () => ({ request, requestForCurrentSession }));

import {
  fetchMyVenueReview,
  fetchVenueReviews,
  normalizeMyVenueReview,
  normalizeVenueReview,
  normalizeVenueReviewPage,
  saveVenueReview,
  VENUE_REVIEWS_PAGE_SIZE,
} from '../../src/api/reviews';

describe('reviews API', () => {
  beforeEach(() => {
    request.mockReset();
    requestForCurrentSession.mockReset();
    request.mockResolvedValue({});
    requestForCurrentSession.mockResolvedValue({});
  });

  it('consulta la lista pública con limit y cursor', async () => {
    request.mockResolvedValue(makeReviewList());

    const page = await fetchVenueReviews(mockVenueSlug, makeCursorParams());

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
    await fetchVenueReviews(mockVenueSlug);

    expect(request).toHaveBeenCalledWith(
      '/public/establishments/sede-norte/reviews',
      { params: { limit: VENUE_REVIEWS_PAGE_SIZE } },
    );
  });

  it('consulta y guarda la reseña propia con la sesión actual', async () => {
    await fetchMyVenueReview(mockEstablishmentId);
    expect(requestForCurrentSession).toHaveBeenCalledWith(
      '/me/establishments/est-1/review',
    );

    await saveVenueReview(mockEstablishmentId, makeReviewWithSpaces());
    expect(requestForCurrentSession).toHaveBeenLastCalledWith(
      '/me/establishments/est-1/review',
      { method: 'PUT', data: { rating: 4, comment: 'Muy bien' } },
    );
  });

  it('un comentario vacío no se envía', async () => {
    await saveVenueReview(mockEstablishmentId, makeBlankComment());

    expect(requestForCurrentSession).toHaveBeenCalledWith(
      '/me/establishments/est-1/review',
      { method: 'PUT', data: { rating: 3 } },
    );
  });

  it('normaliza la página y descarta reseñas sin estrellas válidas', () => {
    const page = normalizeVenueReviewPage(makeInvalidReviewsPage());

    expect(page.items).toEqual([REVIEW]);
    expect(page.ratingAverage).toBe(4.3);
    expect(page.ratingCount).toBe(3);
    expect(page.nextCursor).toBeNull();
  });

  it('una reseña sin nombre usa el nombre genérico y sin id se descarta', () => {
    expect(normalizeVenueReview(makeAnonymousReview())).toMatchObject(
      { authorName: 'Cliente de Global Sport' },
    );
    expect(normalizeVenueReview(makeReviewWithoutId())).toBeNull();
    expect(normalizeVenueReview(null)).toBeNull();
  });

  it('normaliza el estado de la reseña propia', () => {
    expect(
      normalizeMyVenueReview(makeEligibleReviewer()),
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
