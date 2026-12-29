import { ApiError, request, requestForCurrentSession } from './client';

/**
 * Contrato de calificaciones y reseñas de sede.
 *
 * La lista pública llega paginada por cursor (`limit` + `cursor` →
 * `items`/`nextCursor`/`hasMore`) y cada página trae el promedio vigente. La
 * reseña propia se guarda con `PUT` y es única por persona y sede: guardar de
 * nuevo actualiza la misma reseña. Solo puede calificar quien tenga una
 * reserva completada en la sede; la API lo decide con `canReview`.
 */

export interface VenueReview {
  id: string;
  /** Estrellas enteras de 1 a 5. */
  rating: number;
  comment: string | null;
  /** Nombre presentable de quien reseñó; nunca un identificador. */
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface VenueReviewPage {
  items: VenueReview[];
  nextCursor: string | null;
  hasMore: boolean;
  /** Promedio con un decimal; `null` cuando la sede aún no tiene reseñas. */
  ratingAverage: number | null;
  ratingCount: number;
}

export interface MyVenueReview {
  review: VenueReview | null;
  /** Verdadero con al menos una reserva completada en la sede. */
  canReview: boolean;
  ratingAverage: number | null;
  ratingCount: number;
}

export interface SaveVenueReviewInput {
  rating: number;
  comment?: string;
}

export const VENUE_REVIEWS_PAGE_SIZE = 10;
const FALLBACK_AUTHOR_NAME = 'Cliente de Global Sport';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function normalizedRating(value: unknown): number | null {
  if (!isFiniteNumber(value)) return null;
  const rating = Math.round(value);
  if (rating < 1 || rating > 5) return null;
  return rating;
}

function normalizedAverage(value: unknown): number | null {
  if (!isFiniteNumber(value) || value < 1 || value > 5) return null;
  return Math.round(value * 10) / 10;
}

function normalizedCount(value: unknown): number {
  if (!isFiniteNumber(value) || value < 1) return 0;
  return Math.floor(value);
}

function normalizedText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

/** Normaliza una reseña; descarta entradas sin estrellas válidas. */
export function normalizeVenueReview(raw: unknown): VenueReview | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const rating = normalizedRating(value.rating);
  if (rating === null) return null;
  const id = typeof value.id === 'string' ? value.id : '';
  if (!id) return null;

  return {
    id,
    rating,
    comment: nullableString(value.comment),
    authorName: normalizedText(value.authorName, FALLBACK_AUTHOR_NAME),
    createdAt: normalizedText(value.createdAt, ''),
    updatedAt: normalizedText(value.updatedAt, ''),
  };
}

export function normalizeVenueReviewPage(payload: unknown): VenueReviewPage {
  const value = (payload ?? {}) as Record<string, unknown>;
  const rawItems = Array.isArray(value.items) ? value.items : [];
  const items = rawItems
    .map(normalizeVenueReview)
    .filter((item): item is VenueReview => item !== null);

  return {
    items,
    nextCursor: nullableString(value.nextCursor),
    hasMore: value.hasMore === true,
    ratingAverage: normalizedAverage(value.ratingAverage),
    ratingCount: normalizedCount(value.ratingCount),
  };
}

export function normalizeMyVenueReview(payload: unknown): MyVenueReview {
  const value = (payload ?? {}) as Record<string, unknown>;

  return {
    review: normalizeVenueReview(value.review),
    canReview: value.canReview === true,
    ratingAverage: normalizedAverage(value.ratingAverage),
    ratingCount: normalizedCount(value.ratingCount),
  };
}

// Durante un despliegue gradual el servidor puede no publicar estas dos rutas.
async function readReviews<T>(response: Promise<unknown>, normalize: (value: unknown) => T) {
  try {
    return normalize(await response);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** Reseñas públicas de una sede. Solo `limit` y `cursor` viajan al servicio. */
export async function fetchVenueReviews(
  slug: string,
  params: { limit?: number; cursor?: string | null } = {},
): Promise<VenueReviewPage | null> {
  const query: Record<string, string | number> = {
    limit: params.limit ?? VENUE_REVIEWS_PAGE_SIZE,
  };
  if (params.cursor) query.cursor = params.cursor;

  const payload = request<unknown>(
    `/public/establishments/${encodeURIComponent(slug)}/reviews`,
    { params: query },
  );
  return readReviews(payload, normalizeVenueReviewPage);
}

/** Reseña propia y si la persona ya puede calificar la sede. */
export async function fetchMyVenueReview(
  establishmentId: string,
): Promise<MyVenueReview | null> {
  const payload = requestForCurrentSession<unknown>(
    `/me/establishments/${encodeURIComponent(establishmentId)}/review`,
  );
  return readReviews(payload, normalizeMyVenueReview);
}

/**
 * Guarda la reseña propia. Si el comentario va vacío no se envía: la API lo
 * interpreta como una reseña de solo estrellas.
 */
export async function saveVenueReview(
  establishmentId: string,
  input: SaveVenueReviewInput,
): Promise<MyVenueReview> {
  const data: { rating: number; comment?: string } = { rating: input.rating };
  const comment = input.comment?.trim();
  if (comment) data.comment = comment;

  const payload = await requestForCurrentSession<unknown>(
    `/me/establishments/${encodeURIComponent(establishmentId)}/review`,
    { method: 'PUT', data },
  );
  return normalizeMyVenueReview(payload);
}
