import { request } from './client';

/**
 * Contrato público de eventos (m3ah).
 *
 * Acordado con la API en paralelo: `GET /public/events` pagina con
 * `city`, `sport`, `page` y `pageSize` (12 por defecto) y responde
 * `items`/`page`/`pageSize`/`total`/`totalPages`; `GET /public/events/:id`
 * devuelve el mismo item. No hay endpoint de facetas ni de cupos calculados en
 * el cliente: `remainingSlots` llega del servidor y es `null` cuando la sede no
 * publica cupos. Aquí no se inventan fechas, sedes ni plazas.
 */

export interface PublicEventEstablishment {
  id: string;
  name: string;
  slug: string;
  city: string | null;
}

export interface PublicEvent {
  id: string;
  name: string;
  sport: string;
  establishment: PublicEventEstablishment;
  /** ISO 8601 tal como lo publica la API; `null` si no hay fecha. */
  startsAt: string | null;
  endsAt: string | null;
  /** Plazas restantes informadas por el servidor; `null` si no las publica. */
  remainingSlots: number | null;
  registrationOpen: boolean;
}

export interface PublicEventList {
  items: PublicEvent[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PublicEventsQuery {
  city?: string | null;
  sport?: string | null;
  page?: number | null;
  pageSize?: number | null;
}

/** Tamaño de página del contrato; también acota el recorrido de facetas. */
export const PUBLIC_EVENTS_PAGE_SIZE = 12;
export const PUBLIC_EVENTS_MAX_PAGE_SIZE = 48;
/**
 * El contrato no publica `/public/events/filters`, así que las opciones de los
 * selectores se derivan de las primeras páginas del listado. Es un recorrido
 * acotado a propósito: nunca se pagina el catálogo entero para armarlos.
 */
export const PUBLIC_EVENTS_MAX_FACET_PAGES = 3;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizePage(value: number | null | undefined): number {
  if (!isFiniteNumber(value) || value < 1) return 1;
  return Math.floor(value);
}

function normalizePageSize(value: number | null | undefined): number {
  if (!isFiniteNumber(value) || value < 1) return PUBLIC_EVENTS_PAGE_SIZE;
  return Math.min(Math.floor(value), PUBLIC_EVENTS_MAX_PAGE_SIZE);
}

/**
 * Parámetros exactos del contrato. La API rechaza campos desconocidos, así que
 * solo viajan `city`, `sport`, `page` y `pageSize`.
 */
export function buildPublicEventsQueryParams(
  query: PublicEventsQuery,
): Record<string, string | number> {
  const params: Record<string, string | number> = {};

  const city = query.city?.trim();
  if (city) params.city = city;

  const sport = query.sport?.trim();
  if (sport) params.sport = sport;

  params.page = normalizePage(query.page);
  params.pageSize = normalizePageSize(query.pageSize);

  return params;
}

/** ISO válido o `null`: un texto que no se puede leer no se muestra como fecha. */
function isoOrNull(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : value;
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function normalizeEstablishment(raw: unknown): PublicEventEstablishment | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.name !== 'string' || !value.name.trim()) return null;
  if (typeof value.slug !== 'string' || !value.slug.trim()) return null;

  return {
    id: typeof value.id === 'string' ? value.id : '',
    name: value.name,
    slug: value.slug,
    city: nullableString(value.city),
  };
}

/** Item del contrato; se descarta lo que no se puede identificar o enlazar. */
export function normalizePublicEvent(raw: unknown): PublicEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.id !== 'string' || !value.id.trim()) return null;
  if (typeof value.name !== 'string' || !value.name.trim()) return null;
  if (typeof value.sport !== 'string' || !value.sport.trim()) return null;

  const establishment = normalizeEstablishment(value.establishment);
  if (!establishment) return null;

  const slots = value.remainingSlots;
  return {
    id: value.id,
    name: value.name,
    sport: value.sport,
    establishment,
    startsAt: isoOrNull(value.startsAt),
    endsAt: isoOrNull(value.endsAt),
    remainingSlots:
      isFiniteNumber(slots) && slots >= 0 ? Math.floor(slots) : null,
    registrationOpen: value.registrationOpen === true,
  };
}

/** Página del contrato (`items`/`total`/`totalPages`); tolera vacíos. */
export function normalizePublicEventList(payload: unknown): PublicEventList {
  if (!payload || typeof payload !== 'object') {
    return {
      items: [],
      page: 1,
      pageSize: PUBLIC_EVENTS_PAGE_SIZE,
      total: 0,
      totalPages: 0,
    };
  }

  const value = payload as Record<string, unknown>;
  const rawItems = Array.isArray(value.items) ? value.items : [];
  const items = rawItems
    .flatMap((raw) => {
      const event = normalizePublicEvent(raw);
      return event ? [event] : [];
    });

  const page = normalizePage(value.page as number | null | undefined);
  const pageSize = normalizePageSize(value.pageSize as number | null | undefined);
  const total = isFiniteNumber(value.total) ? value.total : items.length;
  const totalPages = isFiniteNumber(value.totalPages)
    ? Math.max(0, Math.floor(value.totalPages))
    : total === 0
      ? 0
      : Math.ceil(total / pageSize);

  return { items, page, pageSize, total, totalPages };
}

/** Lista una página de eventos publicados. */
export async function fetchPublicEvents(
  query: PublicEventsQuery = {},
): Promise<PublicEventList> {
  const payload = await request<unknown>('/public/events', {
    params: buildPublicEventsQueryParams(query),
  });
  return normalizePublicEventList(payload);
}

/** Detalle público de un evento; mismo item que el listado. */
export async function fetchPublicEvent(eventId: string): Promise<PublicEvent> {
  const payload = await request<unknown>(
    `/public/events/${encodeURIComponent(eventId)}`,
  );
  const event = normalizePublicEvent(payload);
  if (!event) {
    throw new Error('La API devolvió un evento sin los datos mínimos.');
  }
  return event;
}

export interface PublicEventFilters {
  cities: string[];
  sports: string[];
}

function sortedUnique(values: string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right, 'es'));
}

/**
 * Ciudades y deportes que aparecen en las primeras páginas del listado real.
 * El API no publica facetas de eventos: se corta a
 * `PUBLIC_EVENTS_MAX_FACET_PAGES` para no recorrer el catálogo completo.
 */
export async function collectPublicEventFilters(
  fetchPage: (query: PublicEventsQuery) => Promise<PublicEventList> = fetchPublicEvents,
): Promise<PublicEventFilters> {
  const cities: string[] = [];
  const sports: string[] = [];

  for (let page = 1; page <= PUBLIC_EVENTS_MAX_FACET_PAGES; page += 1) {
    const result = await fetchPage({ page, pageSize: PUBLIC_EVENTS_PAGE_SIZE });

    for (const event of result.items) {
      if (event.establishment.city) cities.push(event.establishment.city);
      sports.push(event.sport);
    }

    if (result.totalPages === 0 || page >= result.totalPages) break;
  }

  return { cities: sortedUnique(cities), sports: sortedUnique(sports) };
}
