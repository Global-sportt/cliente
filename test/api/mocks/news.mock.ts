import { ApiError } from '../../../src/api/client';

export const publicItem = {
  id: 'news-1',
  establishmentId: 'est-1',
  title: 'Torneo de fin de semana',
  body: 'Inscripciones abiertas.',
  publishedAt: '2026-12-10T10:00:00.000Z',
  endsAt: null,
};

export const panelItem = { ...publicItem, authorId: 'user-1' };

export function failure(status: number, code: string): ApiError {
  return new ApiError(status, { status, code, message: 'x' });
}

export const makeNewsItemInput = () => ({
  ...panelItem,
  endsAt: '2030-01-05T05:00:00.000Z',
});

export const makeNewsItemInput2 = () => ({ ...publicItem, publishedAt: 7 });

export const makeNewsPageInput = () => ({
  items: [publicItem, { id: 'roto' }],
  nextCursor: 'c-2',
  hasMore: true,
});

export const makeNewsPageInput2 = () => ({ nope: true });

export const makeHttp200Items = () => ({
  status: 200,
  data: { items: [panelItem], nextCursor: null, hasMore: false },
});

export const mockEstablishmentId = 'est-1';

export const makeVenueNewsInput = () => ({ limit: 50 });

export const makeHttp201Response = () => ({
  status: 201,
  data: { ...panelItem, title: 'Nueva', body: 'Cuerpo' },
});

export const makePublishVenueNews = () => ({
  title: 'Nueva',
  body: 'Cuerpo',
});

export const makeHttp201Response2 = () => ({
  status: 201,
  data: { ...panelItem, establishmentId: null },
});

export const makePublishGeneralNews = () => ({
  title: 'Aviso',
  body: 'Contenido',
  endsAt: '2030-01-05T05:00:00.000Z',
});

export const makeHttp201Id = () => ({ status: 201, data: { id: 'x' } });

export const makePublishVenueNews2 = () => ({ title: 'Nueva', body: 'Cuerpo' });

export const makeHttp200PublicItem = () => ({ status: 200, data: publicItem });

export const makeHttp200Items2 = () => ({
  status: 200,
  data: { items: [publicItem], nextCursor: null, hasMore: false },
});

export const makePublicNewsInput = () => ({ limit: 20 });

export const mockNewsId = 'news-1';

export const makeNewsNotFoundError = () => ({
  status: 404,
  data: { status: 404, code: 'NEWS_NOT_FOUND' as const, message: 'No existe.' },
});

export const mockFetchPublicNewsItem = 'news-x';

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'second@example.test';

export const mockPassword = 'password';

export const makeHttp201Response3 = () => ({ status: 201, data: { ...panelItem, establishmentId: null } });

export const mockEmail2 = 'first@example.test';

export const makePublishGeneralNews2 = () => ({ title: 'Aviso', body: 'Contenido' });

export const makeErrorError = () => ({
  status: 503,
  code: 'ERROR' as const,
  message: 'Internal Server Error',
});

export const makeHttp200Items3 = () => ({
  status: 200,
  data: { items: [panelItem], nextCursor: 'n2', hasMore: true },
});

export const makeGeneralNewsInput = () => ({ limit: 10, cursor: 'n1' });

export const makeHttp200Id = () => ({ status: 200, data: { id: 'news-1' } });

export const mockFetchPublicNewsItem2 = 'a/b';

export const makeRunLateSessionSwitch = () => ({ url: '/establishments/est-1/news', method: 'post' as const });

export const sampleData = {
  list: 'list',
  failureValue: 403,
  capabilityDenied: 'CAPABILITY_DENIED',
  publish: 'publish',
  failureValue2: 401,
  unauthenticated: 'UNAUTHENTICATED',
  failureValue3: 400,
  validationError: 'VALIDATION_ERROR',
  zero: 0,
  network: 'NETWORK',
  unauthorized: 'UNAUTHORIZED',
  failureValue4: 503,
  unavailable: 'UNAVAILABLE',
  permissionDenied: 'PERMISSION_DENIED',
  failureValue5: 404,
  notFound: 'NOT_FOUND',
  failureValue6: 422,
  failureValue7: 418,
  teapot: 'TEAPOT',
} as const;
