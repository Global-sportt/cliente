import { request } from './client';

/**
 * Contrato público del catálogo de sedes (CU-17tj301jpe1..jpe9).
 *
 * `GET /public/establishments` lista solo sedes activas, paginadas y con
 * filtros por ciudad/deporte. Cuando el cliente envía `latitude`/`longitude`
 * el servicio calcula `distanceKm`; el portal nunca inventa esa distancia.
 * `GET /public/establishments/:slug` devuelve la ficha pública y
 * `GET /public/establishments/filters` las opciones de filtro.
 */

export interface PublicVenueSummary {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  address: string | null;
  sports: string[];
  /** Distancia calculada por el servicio; `null` si no hay origen o coordenadas. */
  distanceKm: number | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  bannerUrl: string | null;
  photoUrl: string | null;
}

export interface PublicVenuePage {
  items: PublicVenueSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PublicOperatingHour {
  dayOfWeek: number;
  opensAtMinutes: number;
  closesAtMinutes: number;
}

export interface PublicVenueSpace {
  id: string;
  name: string;
  sport: string | null;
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
  timezone: string;
  currency: string;
  latitude: number | null;
  longitude: number | null;
  sports: string[];
  photos: string[];
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  bannerUrl: string | null;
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
  page?: number;
  pageSize?: number;
  latitude?: number | null;
  longitude?: number | null;
}

export const PUBLIC_VENUES_PAGE_SIZE = 12;

/** Serializa solo los filtros con valor; coordenadas fuera de rango se omiten. */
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

  if (
    typeof query.latitude === 'number' &&
    Number.isFinite(query.latitude) &&
    query.latitude >= -90 &&
    query.latitude <= 90 &&
    typeof query.longitude === 'number' &&
    Number.isFinite(query.longitude) &&
    query.longitude >= -180 &&
    query.longitude <= 180
  ) {
    params.latitude = query.latitude;
    params.longitude = query.longitude;
  }

  return params;
}

function normalizePage(page: number | undefined): number {
  if (!Number.isFinite(page) || !page || page < 1) return 1;
  return Math.floor(page);
}

function normalizePageSize(pageSize: number | undefined): number {
  if (!Number.isFinite(pageSize) || !pageSize || pageSize < 1) {
    return PUBLIC_VENUES_PAGE_SIZE;
  }
  return Math.min(Math.floor(pageSize), 48);
}

/** Completa las claves de paginación cuando la API no las envía. */
export function normalizeVenuePage(
  page: Partial<PublicVenuePage> | null | undefined,
): PublicVenuePage {
  const items = Array.isArray(page?.items) ? page.items : [];
  const total = Number.isFinite(page?.total) ? Number(page?.total) : items.length;
  const pageSize = normalizePageSize(page?.pageSize);
  const current = normalizePage(page?.page);
  const totalPages =
    Number.isFinite(page?.totalPages) && Number(page?.totalPages) >= 0
      ? Number(page?.totalPages)
      : total === 0
        ? 0
        : Math.ceil(total / pageSize);

  return { items, page: current, pageSize, total, totalPages };
}

export function fetchPublicVenues(
  query: PublicVenuesQuery = {},
): Promise<PublicVenuePage> {
  return request<Partial<PublicVenuePage>>('/public/establishments', {
    params: buildVenuesQueryParams(query),
  }).then(normalizeVenuePage);
}

export function fetchPublicVenue(slug: string): Promise<PublicVenueDetail> {
  return request<PublicVenueDetail>(
    `/public/establishments/${encodeURIComponent(slug)}`,
  );
}

export function fetchPublicCatalogFilters(): Promise<PublicCatalogFilters> {
  return request<Partial<PublicCatalogFilters>>(
    '/public/establishments/filters',
  ).then((data) => ({
    cities: Array.isArray(data.cities) ? data.cities : [],
    sports: Array.isArray(data.sports) ? data.sports : [],
  }));
}
