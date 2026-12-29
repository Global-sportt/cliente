const REVIEW = {
  id: 'rev-1',
  rating: 5,
  comment: 'Canchas impecables',
  authorName: 'Ana R.',
  createdAt: '2026-12-20T14:00:00.000Z',
  updatedAt: '2026-12-20T14:00:00.000Z',
};

export function page(overrides: Record<string, unknown> = {}) {
  return {
    items: [REVIEW],
    nextCursor: null,
    hasMore: false,
    ratingAverage: 4.5,
    ratingCount: 2,
    ...overrides,
  };
}

export const mockSlug = "sede-norte";

export const mockEstablishmentId = "est-1";

export const makeIneligibleReviewer = () => ({
  review: null,
  canReview: false,
  ratingAverage: 4.5,
  ratingCount: 2,
});

export const makePublishedReview = () => ({
  review: { ...REVIEW, rating: 4, comment: 'Muy bien' },
  canReview: true,
  ratingAverage: 4.6,
  ratingCount: 3,
});

export const makeEmptyPage = () => ({ items: [], ratingAverage: null, ratingCount: 0 });

export const makeEmptySummary = () => ({ ratingAverage: null, ratingCount: 0 });

export const makeAuthenticatedState = () => ({ status: 'authenticated' as const });

export const makeEligibleReviewer = () => ({
  review: null,
  canReview: true,
  ratingAverage: 4.5,
  ratingCount: 2,
});

export const makeCommentWithSpaces = () => ({
  target: { value: '  Muy bien  ' },
});

export const makeExistingReview = () => ({
  review: { ...REVIEW, rating: 4, comment: 'Muy bien' },
  canReview: true,
  ratingAverage: 4.5,
  ratingCount: 2,
});

export const makeNewReviewer = () => ({review:null,canReview:true});

export const makeSavedReview = () => ({review:REVIEW,canReview:true});

export const makeEditedComment = () => ({target:{value:'Edición posterior'}});

export const makeComment = () => ({target:{value:'Muy bien'}});

export const makeOversizedComment = () => ('a'.repeat(1001));

export const makeNextCursor = () => ({ hasMore: true, nextCursor: 'cursor-2' });

export const reviewSummary = { ratingAverage: 4.5, ratingCount: 2 };
export const venueIds = { south: 'sur', north: 'norte' };
