export const mine = '/me/establishments/est-1/review';

export const list = '/public/establishments/norte/reviews';

const details = { canReview: true, review: null, ratingCount: 0, ratingAverage: null };

const saved = { ...details, review: {
  id: 'r', rating: 4, comment: 'Buena cancha', authorName: 'Cliente',
  createdAt: '2026-01-01', updatedAt: '2026-01-01',
} };

export const makeHttp204Response = () => ({status:204});

export const mockSlug = "norte";

export const mockEstablishmentId = "est-1";

export const makeComment = () => ({target:{value:'Buena cancha'}});

export const makeHttp404Response = () => ({status:404});

export const makeHttp200Details = () => ({status:200,data:details});

export const makeSaveErrors = () => ([403,404,500,'network','timeout'] as const);

export const makeRecoverableErrors = () => ([401,403]);

const mockAccessToken = 'actualizado';

export const makeHttp200CsrfToken = () => ({status:200,data:{csrfToken:'nuevo'}});

export const makeHttp200Saved = () => ({status:200,data:saved});

export const mockEmail = 'cliente@example.test';

export const mockPassword = 'fixture';

export const makeLateResponses = () => ([200,401]);

export const makeVenueReviewInput = () => ({rating:4});

export const makeReviewRequest = () => ({url:mine,method:'put' as const,data:saved});

export const csrfCookies = {
  original: 'reservas_csrf=prueba; path=/',
  updated: 'reservas_csrf=nuevo; path=/',
};

export const makeSessionReply = (user: unknown) => ({
  status: 200,
  data: { user, accessToken: mockAccessToken },
});

export const makeAuthFailure = (status: number) => ({
  status,
  data: { code: status === 401 ? 'UNAUTHENTICATED' : 'CSRF_TOKEN_INVALID' },
});
