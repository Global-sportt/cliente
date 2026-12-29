import { request } from './client';
import { ESTABLISHMENT_SPORT_LABELS } from '../lib/establishmentSport';
import { slugifyEstablishmentName } from '../lib/slugify';

/**
 * Contrato público del catálogo de sedes (CU-17tj301jpe1..jpe9).
 *
 * Verificado contra `api-cu-geo` c562dd6 y `api-cu-cuentas` (mismo contrato):
 * `GET /public/establishments` pagina con `page`/`pageSize` (1–48, 12 por
 * defecto) y responde `items`/`page`/`pageSize`/`total`/`totalPages`. El
 * servicio calcula `distanceKm` cuando recibe `latitude`+`longitude`; el
 * portal no estima ni redondea distancias por su cuenta. No existe paginación
 * por cursor ni `spacesCount` en el contrato público.
 */

export interface PublicVenueSummary {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  address: string | null;
  /** Distancia informada por el servicio en kilómetros; `null` sin origen. */
  distanceKm: number | null;
  sports: string[];
  /** Primera foto de las canchas activas; el listado no envía el arreglo. */
  photoUrl: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  bannerUrl: string | null;
  /** Promedio de estrellas (1 decimal); `null` si la sede no tiene reseñas. */
  ratingAverage: number | null;
  /** Reseñas que forman el promedio. */
  ratingCount: number;
}

export interface PublicVenueList {
  items: PublicVenueSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PublicOperatingHour {
  /** 0 = domingo … 6 = sábado (misma convención que la API). */
  dayOfWeek: number;
  opensAtMinutes: number;
  closesAtMinutes: number;
}

export interface PublicVenueSpace {
  id: string;
  name: string;
  sport: string | null;
  /** La API publica `presentationImageUrl` como `photoUrl`. */
  photoUrl: string | null;
  operatingHours: PublicOperatingHour[];
}

export interface PublicVenueDetail {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  city: string | null;
  address: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  cancellationPolicy: string | null;
  usagePolicy: string | null;
  rules: string | null;
  timezone: string;
  currency: string;
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
  sports: string[];
  photos: string[];
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  bannerUrl: string | null;
  /** Promedio de estrellas (1 decimal); `null` si la sede no tiene reseñas. */
  ratingAverage: number | null;
  /** Reseñas que forman el promedio. */
  ratingCount: number;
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
  latitude?: number | null;
  longitude?: number | null;
}

export interface GeoPointQuery {
  latitude?: number | null;
  longitude?: number | null;
}

export const PUBLIC_VENUES_PAGE_SIZE = 12;
export const PUBLIC_VENUES_MAX_PAGE_SIZE = 48;
export const PUBLIC_CATALOG_FILTERS_PATH = '/public/establishments/filters';
/**
 * Tope de páginas para derivar facetas cuando el API no publica
 * `/public/establishments/filters`. Es un respaldo acotado: se prefieren las
 * facetas del servicio y no se recorre el catálogo entero para deducirlas.
 */
export const MAX_FACET_PAGES = 3;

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

/**
 * Parámetros exactos del contrato: el API rechaza campos desconocidos, así que
 * nunca se envían `limit`/`cursor`. Las coordenadas viajan juntas o no viajan.
 */
export function buildVenuesQueryParams(
  query: PublicVenuesQuery,
): Record<string, string | number> {
  const params: Record<string, string | number> = {};

  const city = query.city?.trim();
  if (city) params.city = city;

  const sport = query.sport?.trim();
  if (sport) params.sport = sport;

  params.page = normalizePage(query.page);
  params.pageSize = normalizePageSize(query.pageSize);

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

/** El contrato envía `distanceKm`; se conserva el nombre para no mentir. */
function distanceInKm(value: Record<string, unknown>): number | null {
  if (isFiniteNumber(value.distanceKm)) return value.distanceKm;
  return null;
}

/**
 * Promedio de estrellas que publica el servicio. Un valor fuera de 1–5 o
 * ausente se trata como «sin calificación»: el portal no inventa estrellas.
 */
function publishedRatingAverage(value: Record<string, unknown>): number | null {
  const average = value.ratingAverage;
  if (!isFiniteNumber(average) || average < 1 || average > 5) return null;
  return Math.round(average * 10) / 10;
}

/** Reseñas que sostienen el promedio; 0 si el servicio no lo envía. */
function publishedRatingCount(value: Record<string, unknown>): number {
  const count = value.ratingCount;
  if (!isFiniteNumber(count) || count < 1) return 0;
  return Math.floor(count);
}

/** id del contrato; si faltara se deja vacío para no consultar reservas. */
function textId(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Normaliza un item del listado; descarta entradas sin slug o nombre. */
export function normalizeVenueSummary(raw: unknown): PublicVenueSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.slug !== 'string' || !value.slug) return null;
  if (typeof value.name !== 'string' || !value.name) return null;

  return {
    id: textId(value.id),
    slug: value.slug,
    name: value.name,
    city: nullableString(value.city),
    address: nullableString(value.address),
    distanceKm: distanceInKm(value),
    sports: stringArray(value.sports),
    photoUrl: nullableString(value.photoUrl),
    logoUrl: nullableString(value.logoUrl),
    primaryColor: nullableString(value.primaryColor),
    secondaryColor: nullableString(value.secondaryColor),
    bannerUrl: nullableString(value.bannerUrl),
    ratingAverage: publishedRatingAverage(value),
    ratingCount: publishedRatingCount(value),
  };
}

/** Página del contrato (`items`/`total`/`totalPages`); tolera vacíos. */
export function normalizeVenueList(payload: unknown): PublicVenueList {
  if (!payload || typeof payload !== 'object') {
    return {
      items: [],
      page: 1,
      pageSize: PUBLIC_VENUES_PAGE_SIZE,
      total: 0,
      totalPages: 0,
    };
  }

  const value = payload as Record<string, unknown>;
  const rawItems = Array.isArray(value.items) ? value.items : [];
  const items = rawItems
    .map(normalizeVenueSummary)
    .filter((item): item is PublicVenueSummary => item !== null);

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

/** Lista una página del catálogo público. Sin cursor: el contrato es `page`. */
export async function fetchPublicVenues(
  query: PublicVenuesQuery = {},
): Promise<PublicVenueList> {
  const payload = await request<unknown>('/public/establishments', {
    params: buildVenuesQueryParams(query),
  });
  return normalizeVenueList(payload);
}

function normalizeOperatingHours(raw: unknown): PublicOperatingHour[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const hour = entry as Record<string, unknown>;
    if (
      !isFiniteNumber(hour.dayOfWeek) ||
      !isFiniteNumber(hour.opensAtMinutes) ||
      !isFiniteNumber(hour.closesAtMinutes)
    ) {
      return [];
    }
    return [
      {
        dayOfWeek: hour.dayOfWeek,
        opensAtMinutes: hour.opensAtMinutes,
        closesAtMinutes: hour.closesAtMinutes,
      },
    ];
  });
}

function normalizeSpace(raw: unknown): PublicVenueSpace | null {
  if (!raw || typeof raw !== 'object') return null;
  const space = raw as Record<string, unknown>;
  if (typeof space.id !== 'string' || typeof space.name !== 'string') return null;

  return {
    id: space.id,
    name: space.name,
    sport: nullableString(space.sport),
    photoUrl: nullableString(space.photoUrl ?? space.presentationImageUrl),
    operatingHours: normalizeOperatingHours(space.operatingHours),
  };
}

/** Normaliza la ficha; el contrato publica `distanceKm` y `photoUrl`. */
export function normalizeVenueDetail(payload: unknown): PublicVenueDetail {
  const value = (payload ?? {}) as Record<string, unknown>;
  const spaces = Array.isArray(value.spaces)
    ? value.spaces.flatMap((raw) => {
        const space = normalizeSpace(raw);
        return space ? [space] : [];
      })
    : [];

  return {
    id: textId(value.id),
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
    distanceKm: distanceInKm(value),
    sports: stringArray(value.sports),
    photos: stringArray(value.photos),
    logoUrl: nullableString(value.logoUrl),
    primaryColor: nullableString(value.primaryColor),
    secondaryColor: nullableString(value.secondaryColor),
    bannerUrl: nullableString(value.bannerUrl),
    ratingAverage: publishedRatingAverage(value),
    ratingCount: publishedRatingCount(value),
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
 * Facetas derivadas del catálogo real. Respaldo acotado para cuando el API no
 * publica `/public/establishments/filters`: se corta a `MAX_FACET_PAGES` para
 * no paginar el catálogo completo solo para armar los selectores.
 */
export async function collectCatalogFacets(
  fetchPage: (
    query: PublicVenuesQuery,
  ) => Promise<PublicVenueList> = fetchPublicVenues,
): Promise<PublicCatalogFilters> {
  const cities = new Map<string, FilterOption>();
  const sports = new Map<string, FilterOption>();

  for (let page = 1; page <= MAX_FACET_PAGES; page += 1) {
    const result = await fetchPage({
      page,
      pageSize: PUBLIC_VENUES_MAX_PAGE_SIZE,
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

    if (result.totalPages === 0 || page >= result.totalPages) break;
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
 * Facetas de ciudad y deporte. Usa el endpoint dedicado (existe en el API
 * real) y, si falla, las deriva con un recorrido acotado.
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
