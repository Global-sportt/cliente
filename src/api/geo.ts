import { ApiError, request } from './client';
import { ESTABLISHMENT_SPORT_LABELS } from '../lib/establishmentSport';
import { slugifyEstablishmentName } from '../lib/slugify';

/**
 * Contrato público del catálogo de sedes (CU-17tj301jpe1..jpe9).
 *
 * El contrato (`/tmp/cu-geo.md`) define `GET /public/establishments` con
 * `page`/`pageSize` y `distanceKm`. El API en curso responde por cursor
 * (`limit`/`cursor`, `data`/`nextCursor`, `distanceMeters`). Este cliente
 * negocia una vez por sesión: intenta el contrato paginado y, si el API
 * rechaza esos parámetros, sigue con cursor. En ambos casos el portal nunca
 * inventa la distancia: solo muestra la que calcula el servicio.
 */

export interface PublicVenueSummary {
  slug: string;
  name: string;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Metros informados por el servicio; `null` si no hay origen o coordenadas. */
  distanceMeters: number | null;
  sports: string[];
  photos: string[];
  spacesCount: number;
  /** Campos de marca opcionales: el API puede no enviarlos. */
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  bannerUrl?: string | null;
}

export interface PublicVenueList {
  items: PublicVenueSummary[];
  /** Siguiente página: cursor opaco o número de página sintetizado. */
  nextCursor: string | null;
  /** Total de sedes; solo el contrato paginado lo informa. */
  total: number | null;
  /** Número de página actual cuando el API lo informa. */
  page: number | null;
  pageSize: number | null;
  totalPages: number | null;
}

export interface PublicOperatingHour {
  dayOfWeek: number;
  opensAtMinutes: number;
  closesAtMinutes: number;
}

export interface PublicVenueSpace {
  id: string;
  name: string;
  slug?: string | null;
  sport: string | null;
  presentationImageUrl?: string | null;
  photoUrl?: string | null;
  operatingHours?: PublicOperatingHour[];
}

export interface PublicVenueDetail {
  slug: string;
  name: string;
  description?: string | null;
  city: string | null;
  address: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  cancellationPolicy?: string | null;
  usagePolicy?: string | null;
  rules?: string | null;
  timezone: string;
  currency: string;
  latitude: number | null;
  longitude: number | null;
  distanceMeters?: number | null;
  sports: string[];
  photos: string[];
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  bannerUrl?: string | null;
  spaces: PublicVenueSpace[];
}

export interface FilterOption {
  slug: string;
  name: string;
  count?: number;
}

export interface PublicCatalogFilters {
  cities: FilterOption[];
  sports: FilterOption[];
}

export interface PublicVenuesQuery {
  city?: string | null;
  sport?: string | null;
  page?: number | null;
  pageSize?: number | null;
  cursor?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface GeoPointQuery {
  latitude?: number | null;
  longitude?: number | null;
}

export type CatalogPagination = 'page' | 'cursor';

export const PUBLIC_VENUES_PAGE_SIZE = 12;
export const PUBLIC_VENUES_MAX_PAGE_SIZE = 48;
export const PUBLIC_VENUES_MAX_CURSOR_SIZE = 50;
export const PUBLIC_CATALOG_FILTERS_PATH = '/public/establishments/filters';
/** Tope de páginas para derivar facetas/sitemap cuando el API no las ofrece. */
export const MAX_FACET_PAGES = 20;

let paginationMode: CatalogPagination | null = null;

/** Solo pruebas: olvida el modo negociado con el API. */
export function resetCatalogPagination(): void {
  paginationMode = null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizePage(value: number | null | undefined): number {
  if (!isFiniteNumber(value) || value < 1) return 1;
  return Math.floor(value);
}

function normalizePageSize(value: number | null | undefined): number {
  if (!isFiniteNumber(value) || value < 1) return PUBLIC_VENUES_PAGE_SIZE;
  return Math.min(Math.floor(value), PUBLIC_VENUES_MAX_PAGE_SIZE);
}

function normalizeCursorSize(value: number | null | undefined): number {
  if (!isFiniteNumber(value) || value < 1) return PUBLIC_VENUES_PAGE_SIZE;
  return Math.min(Math.floor(value), PUBLIC_VENUES_MAX_CURSOR_SIZE);
}

/** Solo acepta coordenadas completas y dentro de rango. */
export function validCoordinates(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): { latitude: number; longitude: number } | null {
  if (
    isFiniteNumber(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    isFiniteNumber(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  ) {
    return { latitude, longitude };
  }
  return null;
}

/** Parámetros exactos de cada contrato: el API rechaza campos desconocidos. */
export function buildVenuesQueryParams(
  query: PublicVenuesQuery,
  mode: CatalogPagination = 'page',
): Record<string, string | number> {
  const params: Record<string, string | number> = {};

  const city = query.city?.trim();
  if (city) params.city = city;

  const sport = query.sport?.trim();
  if (sport) params.sport = sport;

  if (mode === 'cursor') {
    params.limit = normalizeCursorSize(query.pageSize);
    const cursor = query.cursor?.trim();
    if (cursor) params.cursor = cursor;
  } else {
    params.page = normalizePage(query.page);
    params.pageSize = normalizePageSize(query.pageSize);
  }

  const point = validCoordinates(query.latitude, query.longitude);
  if (point) {
    params.latitude = point.latitude;
    params.longitude = point.longitude;
  }

  return params;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter(
        (item): item is string => typeof item === 'string' && Boolean(item),
      ),
    ),
  ];
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function distanceInMeters(value: Record<string, unknown>): number | null {
  if (isFiniteNumber(value.distanceMeters)) return value.distanceMeters;
  if (isFiniteNumber(value.distanceKm)) return value.distanceKm * 1000;
  return null;
}

function photoUrls(value: Record<string, unknown>): string[] {
  const photos = stringArray(value.photos);
  if (photos.length > 0) return photos;
  const single = nullableString(value.photoUrl);
  return single ? [single] : [];
}

/** Normaliza un item del listado; descarta entradas sin slug o nombre. */
export function normalizeVenueSummary(raw: unknown): PublicVenueSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.slug !== 'string' || !value.slug) return null;
  if (typeof value.name !== 'string' || !value.name) return null;

  return {
    slug: value.slug,
    name: value.name,
    city: nullableString(value.city),
    address: nullableString(value.address),
    latitude: isFiniteNumber(value.latitude) ? value.latitude : null,
    longitude: isFiniteNumber(value.longitude) ? value.longitude : null,
    distanceMeters: distanceInMeters(value),
    sports: stringArray(value.sports),
    photos: photoUrls(value),
    spacesCount: isFiniteNumber(value.spacesCount) ? value.spacesCount : 0,
    logoUrl: nullableString(value.logoUrl),
    primaryColor: nullableString(value.primaryColor),
    secondaryColor: nullableString(value.secondaryColor),
    bannerUrl: nullableString(value.bannerUrl),
  };
}

/** true si la respuesta es del contrato paginado (`items`), no del cursor. */
export function isPagePayload(payload: unknown): boolean {
  return (
    Boolean(payload) &&
    typeof payload === 'object' &&
    Array.isArray((payload as Record<string, unknown>).items)
  );
}

/**
 * Acepta la página clásica (`items`/`total`/`totalPages`) y la respuesta por
 * cursor (`data`/`nextCursor`). En modo paginado el siguiente cursor es el
 * número de página, para que la UI acumule igual en ambos contratos.
 */
export function normalizeVenueList(payload: unknown): PublicVenueList {
  if (!payload || typeof payload !== 'object') {
    return {
      items: [],
      nextCursor: null,
      total: 0,
      page: 1,
      pageSize: PUBLIC_VENUES_PAGE_SIZE,
      totalPages: 0,
    };
  }
  const value = payload as Record<string, unknown>;
  const rawItems = Array.isArray(value.data)
    ? value.data
    : Array.isArray(value.items)
      ? value.items
      : [];

  const items = rawItems
    .map(normalizeVenueSummary)
    .filter((item): item is PublicVenueSummary => item !== null);

  if (isPagePayload(payload)) {
    const page = normalizePage(value.page as number | null | undefined);
    const pageSize = normalizePageSize(value.pageSize as number | null | undefined);
    const total = isFiniteNumber(value.total) ? value.total : items.length;
    const totalPages = isFiniteNumber(value.totalPages)
      ? Math.max(0, Math.floor(value.totalPages))
      : total === 0
        ? 0
        : Math.ceil(total / pageSize);
    const hasMore = page < totalPages;

    return {
      items,
      nextCursor: hasMore ? String(page + 1) : null,
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  return {
    items,
    nextCursor:
      typeof value.nextCursor === 'string' && value.nextCursor
        ? value.nextCursor
        : null,
    total: isFiniteNumber(value.total) ? value.total : null,
    page: null,
    pageSize: isFiniteNumber(value.pageSize) ? value.pageSize : null,
    totalPages: null,
  };
}

async function requestPage(
  query: PublicVenuesQuery,
): Promise<{ list: PublicVenueList; pagePayload: boolean }> {
  const payload = await request<unknown>('/public/establishments', {
    params: buildVenuesQueryParams(query, 'page'),
  });
  return { list: normalizeVenueList(payload), pagePayload: isPagePayload(payload) };
}

async function requestCursor(
  query: PublicVenuesQuery,
): Promise<PublicVenueList> {
  const payload = await request<unknown>('/public/establishments', {
    params: buildVenuesQueryParams(query, 'cursor'),
  });
  return normalizeVenueList(payload);
}

/**
 * Lista paginada. Negocia el contrato una vez: el contrato paginado primero y,
 * si el API responde 400 por parámetros desconocidos, cursor. Un cursor
 * numérico en modo paginado es el número de página sintetizado.
 */
export async function fetchPublicVenues(
  query: PublicVenuesQuery = {},
): Promise<PublicVenueList> {
  if (paginationMode === 'cursor') {
    return requestCursor(query);
  }

  if (paginationMode === 'page') {
    const page =
      query.cursor && /^\d+$/.test(query.cursor)
        ? Number(query.cursor)
        : query.page;
    return (await requestPage({ ...query, page })).list;
  }

  try {
    const { list, pagePayload } = await requestPage(query);
    paginationMode = pagePayload ? 'page' : 'cursor';
    return list;
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) {
      paginationMode = 'cursor';
      return requestCursor(query);
    }
    throw error;
  }
}

/** Normaliza la ficha: acepta `distanceKm` y `distanceMeters`. */
export function normalizeVenueDetail(payload: unknown): PublicVenueDetail {
  const value = (payload ?? {}) as Record<string, unknown>;
  const spaces = Array.isArray(value.spaces)
    ? value.spaces.flatMap((raw) => {
        if (!raw || typeof raw !== 'object') return [];
        const space = raw as Record<string, unknown>;
        if (typeof space.id !== 'string' || typeof space.name !== 'string') {
          return [];
        }
        return [
          {
            id: space.id,
            name: space.name,
            slug: nullableString(space.slug),
            sport: nullableString(space.sport),
            presentationImageUrl: nullableString(space.presentationImageUrl),
            photoUrl: nullableString(space.photoUrl),
            ...(Array.isArray(space.operatingHours)
              ? { operatingHours: space.operatingHours as PublicOperatingHour[] }
              : {}),
          },
        ];
      })
    : [];

  return {
    slug: String(value.slug ?? ''),
    name: String(value.name ?? ''),
    description: nullableString(value.description),
    city: nullableString(value.city),
    address: nullableString(value.address),
    contactPhone: nullableString(value.contactPhone),
    contactEmail: nullableString(value.contactEmail),
    cancellationPolicy: nullableString(value.cancellationPolicy),
    usagePolicy: nullableString(value.usagePolicy),
    rules: nullableString(value.rules),
    timezone: String(value.timezone ?? ''),
    currency: String(value.currency ?? ''),
    latitude: isFiniteNumber(value.latitude) ? value.latitude : null,
    longitude: isFiniteNumber(value.longitude) ? value.longitude : null,
    distanceMeters: distanceInMeters(value),
    sports: stringArray(value.sports),
    photos: photoUrls(value),
    logoUrl: nullableString(value.logoUrl),
    primaryColor: nullableString(value.primaryColor),
    secondaryColor: nullableString(value.secondaryColor),
    bannerUrl: nullableString(value.bannerUrl),
    spaces,
  };
}

export function fetchPublicVenue(
  slug: string,
  point: GeoPointQuery = {},
): Promise<PublicVenueDetail> {
  const params: Record<string, number> = {};
  const coordinates = validCoordinates(point.latitude, point.longitude);
  if (coordinates) {
    params.latitude = coordinates.latitude;
    params.longitude = coordinates.longitude;
  }

  return request<unknown>(
    `/public/establishments/${encodeURIComponent(slug)}`,
    Object.keys(params).length > 0 ? { params } : {},
  ).then(normalizeVenueDetail);
}

function sportLabel(slug: string): string {
  return (
    ESTABLISHMENT_SPORT_LABELS[slug as keyof typeof ESTABLISHMENT_SPORT_LABELS] ??
    slug
  );
}

function mergeOption(
  options: Map<string, FilterOption>,
  slug: string,
  name: string,
): void {
  if (!slug) return;
  const current = options.get(slug);
  if (current) {
    current.count = (current.count ?? 0) + 1;
    return;
  }
  options.set(slug, { slug, name, count: 1 });
}

function sortOptions(options: Map<string, FilterOption>): FilterOption[] {
  return [...options.values()].sort((left, right) =>
    left.name.localeCompare(right.name, 'es'),
  );
}

/**
 * Facetas derivadas del catálogo real. Es la ruta de respaldo si el API no
 * publica `/public/establishments/filters`; se corta a `MAX_FACET_PAGES` para
 * no recorrer un catálogo infinito.
 */
export async function collectCatalogFacets(
  fetchPage: (
    query: PublicVenuesQuery,
  ) => Promise<PublicVenueList> = fetchPublicVenues,
): Promise<PublicCatalogFilters> {
  const cities = new Map<string, FilterOption>();
  const sports = new Map<string, FilterOption>();
  const seenCursors = new Set<string>();
  let cursor: string | null = null;

  for (let page = 0; page < MAX_FACET_PAGES; page += 1) {
    const result = await fetchPage({
      pageSize: PUBLIC_VENUES_MAX_CURSOR_SIZE,
      cursor,
    });

    for (const venue of result.items) {
      if (venue.city) {
        mergeOption(cities, slugifyEstablishmentName(venue.city), venue.city);
      }
      for (const sport of venue.sports) {
        const slug = slugifyEstablishmentName(sport);
        mergeOption(sports, slug, sportLabel(slug));
      }
    }

    if (!result.nextCursor || seenCursors.has(result.nextCursor)) break;
    seenCursors.add(result.nextCursor);
    cursor = result.nextCursor;
  }

  return { cities: sortOptions(cities), sports: sortOptions(sports) };
}

function normalizeFilters(payload: unknown): PublicCatalogFilters {
  const value = (payload ?? {}) as Record<string, unknown>;
  const normalize = (raw: unknown): FilterOption[] =>
    Array.isArray(raw)
      ? raw.flatMap((entry) => {
          if (!entry || typeof entry !== 'object') return [];
          const option = entry as Record<string, unknown>;
          if (typeof option.slug !== 'string' || !option.slug) return [];
          return [
            {
              slug: option.slug,
              name:
                typeof option.name === 'string' && option.name
                  ? option.name
                  : option.slug,
              ...(isFiniteNumber(option.count) ? { count: option.count } : {}),
            },
          ];
        })
      : [];

  return { cities: normalize(value.cities), sports: normalize(value.sports) };
}

/**
 * Facetas de ciudad y deporte. Usa el endpoint dedicado si existe y, ante
 * cualquier fallo (p. ej. 404 mientras el API no lo publica), las deriva.
 */
export async function fetchPublicCatalogFilters(): Promise<PublicCatalogFilters> {
  try {
    return normalizeFilters(
      await request<unknown>(PUBLIC_CATALOG_FILTERS_PATH),
    );
  } catch {
    return collectCatalogFacets();
  }
}
