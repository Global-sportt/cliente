export const REVIEW = {
  id: 'rev-1',
  rating: 5,
  comment: 'Excelente',
  authorName: 'Ana R.',
  createdAt: '2026-12-20T14:00:00.000Z',
  updatedAt: '2026-12-20T14:00:00.000Z',
};

export const makeReviewList = () => ({
  items: [REVIEW],
  nextCursor: 'abc',
  hasMore: true,
  ratingAverage: 4.5,
  ratingCount: 2,
});

export const mockVenueSlug = 'sede-norte';

export const makeCursorParams = () => ({ cursor: 'abc' });

export const mockEstablishmentId = 'est-1';

export const makeReviewWithSpaces = () => ({ rating: 4, comment: '  Muy bien  ' });

export const makeBlankComment = () => ({ rating: 3, comment: '   ' });

export const makeInvalidReviewsPage = () => ({
  items: [REVIEW, { id: 'mal', rating: 9 }, { rating: 5 }],
  hasMore: true,
  ratingAverage: 4.26,
  ratingCount: 3.9,
});

export const makeAnonymousReview = () => ({ ...REVIEW, authorName: '  ' });

export const makeReviewWithoutId = () => ({ rating: 5 });

export const makeEligibleReviewer = () => ({
  review: null,
  canReview: true,
  ratingAverage: null,
  ratingCount: 0,
});
