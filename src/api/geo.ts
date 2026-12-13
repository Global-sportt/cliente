import { request } from './client';
import { ESTABLISHMENT_SPORT_LABELS } from '../lib/establishmentSport';
import { slugifyEstablishmentName } from '../lib/slugify';

/**
 * Contrato público del catálogo de sedes (CU-17tj301jpe1..jpe9).
 *
 * `GET /public/establishments` lista solo sedes activas, paginadas por cursor
 * (`data` + `nextCursor`) y con filtros por ciudad/deporte. Cuando el cliente
 * envía `latitude`/`longitude` el servicio calcula `distanceMeters`; el portal
 * nunca inventa esa distancia.
 * `GET /public/establishments/:slug` devuelve la ficha pública.
 *
 * El API no expone hoy un endpoint de facetas ni datos de marca por sede: las
 * opciones de filtro se derivan del propio catálogo y la identidad visual cae
 * en el respaldo Global Sport (ver `lib/geo.ts`).
 */

export interface PublicVenueSummary {
  slug: string;
  name: string;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Metros calculados por el servicio; `null` si no hay origen o coordenadas. */
  distanceMeters: number | null;
  sports: string[];
  photos: string[];
  spacesCount: number;
  /** Campos de marca opcionales: hoy el API no los envía. */
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  bannerUrl?: string | null;
}

export interface PublicVenueList {
  items: PublicVenueSummary[];
  /** Cursor opaco de la siguiente página; `null` en la última. */
  nextCursor: string | null;
  /** Solo si el API lo informa; el cursor no siempre trae el total. */
  total: number | null;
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
  /** Franjas de atención; el API puede no enviarlas todavía. */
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
  limit?: number;
  cursor?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface GeoPointQuery {
  latitude?: number | null;
  longitude?: number | null;
}

export const PUBLIC_VENUES_PAGE_SIZE = 12;
export const PUBLIC_VENUES_MAX_PAGE_SIZE = 50;
export const PUBLIC_CATALOG_FILTERS_PATH = '/public/establishments/filters';
/** Tope de páginas para derivar facetas/sitemap cuando el API no las ofrece. */
export const MAX_FACET_PAGES = 20;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeLimit(limit: number | undefined): number {
  if (!isFiniteNumber(limit) || limit < 1) return PUBLIC_VENUES_PAGE_SIZE;
  return Math.min(Math.floor(limit), PUBLIC_VENUES_MAX_PAGE_SIZE);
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

/** Serializa solo los filtros con valor; coordenadas fuera de rango se omiten. */
export function buildVenuesQueryParams(
  query: PublicVenuesQuery,
): Record<string, string | number> {
  const params: Record<string, string | number> = {
    limit: normalizeLimit(query.limit),
  };

  const city = query.city?.trim();
  if (city) params.city = city;

  const sport = query.sport?.trim();
  if (sport) params.sport = sport;

  const cursor = query.cursor?.trim();
  if (cursor) params.cursor = cursor;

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
    distanceMeters: isFiniteNumber(value.distanceMeters)
      ? value.distanceMeters
      : null,
    sports: stringArray(value.sports),
    photos: stringArray(value.photos),
    spacesCount: isFiniteNumber(value.spacesCount) ? value.spacesCount : 0,
    logoUrl: nullableString(value.logoUrl),
    primaryColor: nullableString(value.primaryColor),
    secondaryColor: nullableString(value.secondaryColor),
    bannerUrl: nullableString(value.bannerUrl),
  };
}

/**
 * Acepta la respuesta por cursor (`data`/`nextCursor`) y, por compatibilidad,
 * una página clásica (`items`/`total`) sin cursor.
 */
export function normalizeVenueList(payload: unknown): PublicVenueList {
  if (!payload || typeof payload !== 'object') {
    return { items: [], nextCursor: null, total: 0 };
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

  const nextCursor =
    typeof value.nextCursor === 'string' && value.nextCursor
      ? value.nextCursor
      : null;

  return {
    items,
    nextCursor,
    total: isFiniteNumber(value.total) ? value.total : null,
  };
}

export function fetchPublicVenues(
  query: PublicVenuesQuery = {},
): Promise<PublicVenueList> {
  return request<unknown>('/public/establishments', {
    params: buildVenuesQueryParams(query),
  }).then(normalizeVenueList);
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

  return request<PublicVenueDetail>(
    `/public/establishments/${encodeURIComponent(slug)}`,
    Object.keys(params).length > 0 ? { params } : {},
  );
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
 * Facetas derivadas del catálogo real. Es la ruta de respaldo mientras el API
 * no publique `/public/establishments/filters`; se corta a `MAX_FACET_PAGES`
 * para no recorrer un catálogo infinito.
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
      limit: PUBLIC_VENUES_MAX_PAGE_SIZE,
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
 * cualquier fallo (hoy responde 404), las deriva de las sedes activas.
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
