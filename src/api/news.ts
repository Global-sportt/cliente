import { ApiError, request, requestForCurrentSession } from './client';

/**
 * Noticias de `api-cu-planes`.
 *
 * Contrato real (`src/modules/news`): `title`, `body`, `publishedAt` y una
 * vigencia opcional `endsAt` (`null` = no caduca). `establishmentId` es `null`
 * en las generales. No existe categoría, imagen, estado editable ni
 * `PUT/DELETE`: el panel solo publica.
 *
 * El feed público (`GET /public/news`) omite `authorId`: la ruta es anónima y
 * no revela quién publicó.
 */
export interface NewsItem {
  id: string;
  /** `null` en las noticias generales de la plataforma. */
  establishmentId: string | null;
  /** Presente en las rutas autenticadas; el feed público no lo expone. */
  authorId?: string;
  title: string;
  body: string;
  publishedAt: string;
  /** Fin de vigencia en ISO-8601; `null` = sin caducidad. */
  endsAt: string | null;
}

export interface NewsPage {
  items: NewsItem[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface NewsInput {
  title: string;
  body: string;
  /** ISO-8601 futuro; se omite si la noticia no caduca. */
  endsAt?: string;
}

/** `limit` aceptado por el API: 1–50, 20 por defecto. */
export const NEWS_LIST_MAX_LIMIT = 50;
export const NEWS_LIST_DEFAULT_LIMIT = 20;

export interface NewsListQuery {
  limit?: number;
  cursor?: string;
}

export const newsKeys = {
  generalLists: () => ['news', 'general'] as const,
  venueLists: (establishmentId: string) => ['news', 'venue', establishmentId] as const,
  general: (query: NewsListQuery = {}) => ['news', 'general', query] as const,
  venue: (establishmentId: string, query: NewsListQuery = {}) =>
    ['news', 'venue', establishmentId, query] as const,
  publicList: () => ['news', 'public', 'list'] as const,
  publicItem: (newsId: string) => ['news', 'public', 'item', newsId] as const,
};

function contractError(code: string, message: string): ApiError {
  return new ApiError(502, { status: 502, code, message });
}

/**
 * Proyección tolerante al contrato: una fila sin `id`, `title`, `body` o
 * `publishedAt` no se puede pintar y se descarta en vez de rellenarse.
 */
export function normalizeNewsItem(value: unknown): NewsItem | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Partial<NewsItem>;

  if (
    typeof row.id !== 'string' ||
    typeof row.title !== 'string' ||
    typeof row.body !== 'string' ||
    typeof row.publishedAt !== 'string'
  ) {
    return null;
  }

  return {
    id: row.id,
    establishmentId:
      typeof row.establishmentId === 'string' ? row.establishmentId : null,
    ...(typeof row.authorId === 'string' ? { authorId: row.authorId } : {}),
    title: row.title,
    body: row.body,
    publishedAt: row.publishedAt,
    endsAt: typeof row.endsAt === 'string' ? row.endsAt : null,
  };
}

/**
 * La página llega como `{ items, nextCursor, hasMore }`; se acepta también un
 * array suelto para no romper durante un despliegue parcial del API.
 */
export function normalizeNewsPage(data: unknown): NewsPage {
  const rawItems = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as NewsPage).items)
      ? (data as NewsPage).items
      : null;

  if (!rawItems) {
    throw contractError(
      'NEWS_LIST_CONTRACT_INVALID',
      'El API devolvió un listado de noticias inválido.',
    );
  }

  const items = rawItems
    .map(normalizeNewsItem)
    .filter((item): item is NewsItem => item !== null);

  if (Array.isArray(data)) {
    return { items, nextCursor: null, hasMore: false };
  }

  const page = data as Partial<NewsPage>;
  return {
    items,
    nextCursor: typeof page.nextCursor === 'string' ? page.nextCursor : null,
    hasMore: Boolean(page.hasMore),
  };
}

/**
 * Noticias generales de la plataforma (`GET /news`).
 *
 * Es una ruta con sesión: la petición viaja con la versión de sesión que la
 * inició, así una respuesta que llega después de cambiar de cuenta no se
 * pinta en el panel de la cuenta nueva.
 */
export async function fetchGeneralNews(
  query: NewsListQuery = {},
): Promise<NewsPage> {
  return normalizeNewsPage(
    await requestForCurrentSession<unknown>('/news', {
      params: { limit: query.limit, cursor: query.cursor },
    }),
  );
}

/** Noticias de una sede (`GET /establishments/:id/news`), ligada a la sesión. */
export async function fetchVenueNews(
  establishmentId: string,
  query: NewsListQuery = {},
): Promise<NewsPage> {
  return normalizeNewsPage(
    await requestForCurrentSession<unknown>(
      `/establishments/${encodeURIComponent(establishmentId)}/news`,
      { params: { limit: query.limit, cursor: query.cursor } },
    ),
  );
}

/** Noticia general publicada por el Maestro (`POST /news`), ligada a la sesión. */
export async function publishGeneralNews(input: NewsInput): Promise<NewsItem> {
  return toCreated(
    await requestForCurrentSession<unknown>('/news', {
      method: 'POST',
      data: input,
    }),
  );
}

/** Noticia de una sede (`POST /establishments/:id/news`), ligada a la sesión. */
export async function publishVenueNews(
  establishmentId: string,
  input: NewsInput,
): Promise<NewsItem> {
  return toCreated(
    await requestForCurrentSession<unknown>(
      `/establishments/${encodeURIComponent(establishmentId)}/news`,
      { method: 'POST', data: input },
    ),
  );
}

/**
 * Listado público (`GET /public/news`, sin sesión).
 *
 * Devuelve solo noticias activas y vigentes; el alcance se deriva de
 * `establishmentId`, no es un campo del API.
 */
export async function fetchPublicNews(
  query: NewsListQuery = {},
): Promise<NewsPage> {
  return normalizeNewsPage(
    await request<unknown>('/public/news', {
      params: { limit: query.limit, cursor: query.cursor },
    }),
  );
}

/** Detalle público (`GET /public/news/:id`, sin sesión). */
export async function fetchPublicNewsItem(newsId: string): Promise<NewsItem> {
  const item = normalizeNewsItem(
    await request<unknown>(
      `/public/news/${encodeURIComponent(newsId)}`,
    ),
  );

  if (!item) {
    throw contractError(
      'NEWS_CONTRACT_INVALID',
      'El API devolvió una noticia inválida.',
    );
  }

  return item;
}

function toCreated(data: unknown): NewsItem {
  const item = normalizeNewsItem(data);
  if (!item) {
    throw contractError(
      'NEWS_CONTRACT_INVALID',
      'El API no devolvió la noticia publicada.',
    );
  }
  return item;
}

/**
 * Copy de los errores del API de noticias.
 *
 * Nunca se muestra el mensaje crudo de un 5xx: el cliente HTTP cae a
 * `statusText` cuando el cuerpo no es JSON y el usuario leería
 * "Internal Server Error".
 */
export function newsErrorMessage(
  error: unknown,
  action: 'list' | 'publish',
): string {
  if (!(error instanceof ApiError)) {
    return action === 'list'
      ? 'No pudimos cargar las noticias. Intenta de nuevo.'
      : 'No pudimos publicar la noticia. Intenta de nuevo.';
  }

  if (error.status === 0) {
    return 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.';
  }

  if (error.status === 401) {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  }

  if (error.status >= 500) {
    return 'El servidor no respondió correctamente. Intenta de nuevo en unos minutos.';
  }

  if (error.code === 'CAPABILITY_DENIED') {
    return 'El plan de esta sede no incluye noticias.';
  }

  if (error.status === 403) {
    return action === 'list'
      ? 'Tu rol no permite leer las noticias de esta sede.'
      : 'Tu rol no permite publicar esta noticia.';
  }

  if (error.status === 404) {
    return 'Esa noticia ya no está publicada.';
  }

  if (error.status === 400 || error.status === 422) {
    return 'Revisa el título, el contenido y la vigencia: el servidor rechazó la noticia.';
  }

  return action === 'list'
    ? 'No pudimos cargar las noticias. Intenta de nuevo.'
    : 'No pudimos publicar la noticia. Intenta de nuevo.';
}
