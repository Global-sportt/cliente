import type { FilterOption, PublicOperatingHour } from '../api/geo';
import { ESTABLISHMENT_SPORT_LABELS } from './establishmentSport';

export const GLOBAL_SPORT_PRIMARY = '#082b55';
export const GLOBAL_SPORT_SECONDARY = '#087cc1';

export interface VenueBranding {
  logoUrl: string | null;
  bannerUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
}

function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.startsWith('//')) return null;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const url = new URL(trimmed, 'https://globalsport.invalid');
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return trimmed;
  } catch {
    return null;
  }
}

function safeHexColor(
  value: string | null | undefined,
  fallback: string,
): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed) ? trimmed : fallback;
}

/**
 * Identidad visual de la sede con respaldo Global Sport. Un color o una URL
 * inválidos no llegan al DOM: se usa el valor de marca.
 */
export function venueBranding(input: {
  logoUrl?: string | null;
  bannerUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
}): VenueBranding {
  return {
    logoUrl: safeHttpUrl(input.logoUrl),
    bannerUrl: safeHttpUrl(input.bannerUrl),
    primaryColor: safeHexColor(input.primaryColor, GLOBAL_SPORT_PRIMARY),
    secondaryColor: safeHexColor(input.secondaryColor, GLOBAL_SPORT_SECONDARY),
  };
}

/** Solo URLs de imagen http(s) o same-origin; descarta `javascript:`, data, etc. */
export function safeImageUrl(value: string | null | undefined): string | null {
  return safeHttpUrl(value);
}

/**
 * Etiqueta de distancia a partir de los kilómetros que informa el servicio.
 * Devuelve `null` si no hay un número válido: el portal no inventa distancias
 * ni asume un origen cuando falta la ubicación.
 */
export function venueDistanceLabel(
  distanceKm: number | null | undefined,
): string | null {
  if (
    typeof distanceKm !== 'number' ||
    !Number.isFinite(distanceKm) ||
    distanceKm < 0
  ) {
    return null;
  }

  if (distanceKm < 1) {
    const meters = Math.round((distanceKm * 1000) / 50) * 50;
    return `${meters} m`;
  }

  const formatted = new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(distanceKm);
  return `${formatted} km`;
}

const DAY_NAMES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

function formatMinutes(minutes: number): string {
  const safe = Math.max(0, Math.min(24 * 60, Math.floor(minutes)));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export interface DaySchedule {
  dayOfWeek: number;
  dayName: string;
  ranges: string[];
}

/** Agrupa las franjas por día y las ordena de domingo a sábado. */
export function formatOperatingHours(
  hours: PublicOperatingHour[] | null | undefined,
): DaySchedule[] {
  if (!Array.isArray(hours)) return [];

  const byDay = new Map<number, string[]>();
  for (const hour of hours) {
    if (
      !hour ||
      !Number.isInteger(hour.dayOfWeek) ||
      hour.dayOfWeek < 0 ||
      hour.dayOfWeek > 6
    ) {
      continue;
    }
    const ranges = byDay.get(hour.dayOfWeek) ?? [];
    ranges.push(
      `${formatMinutes(hour.opensAtMinutes)}–${formatMinutes(hour.closesAtMinutes)}`,
    );
    byDay.set(hour.dayOfWeek, ranges);
  }

  return [...byDay.entries()]
    .sort(([left], [right]) => left - right)
    .map(([dayOfWeek, ranges]) => ({
      dayOfWeek,
      dayName: DAY_NAMES[dayOfWeek],
      ranges: ranges.sort((left, right) => left.localeCompare(right, 'es-CO')),
    }));
}

/** Normaliza un slug de ruta (ciudad/deporte/sede) sin perder Unicode raro. */
export function normalizeSlug(value: string | null | undefined): string {
  if (!value) return '';
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // Un slug mal codificado se usa tal cual, recortado.
  }
  return decoded.trim().toLowerCase();
}

export function humanizeSlug(slug: string | null | undefined): string {
  const normalized = normalizeSlug(slug);
  if (!normalized) return '';
  return normalized
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function venuePath(slug: string): string {
  return `/sedes/${encodeURIComponent(slug)}`;
}

export function cityPath(slug: string): string {
  return `/sedes/ciudad/${encodeURIComponent(slug)}`;
}

export function sportPath(slug: string): string {
  return `/sedes/deporte/${encodeURIComponent(slug)}`;
}

/** Nombre legible de una opción de filtro, con el slug como respaldo. */
export function filterLabel(
  options: FilterOption[] | null | undefined,
  slug: string,
): string {
  const match = options?.find((option) => option.slug === slug);
  return match?.name ?? humanizeSlug(slug);
}

/** Lee `?page=` sin aceptar NaN, negativos ni decimales. */
export function parsePageParam(value: string | null | undefined): number {
  if (!value) return 1;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/** Lista ORDENADA y sin duplicados de deportes de una sede. */
export function venueSports(sports: string[] | null | undefined): string[] {
  if (!Array.isArray(sports)) return [];
  return [...new Set(sports.map((sport) => sport.trim()).filter(Boolean))];
}

/**
 * Nombre visible de un deporte. La API publica el slug (`futbol`), así que la
 * ficha y las tarjetas muestran la etiqueta; un slug desconocido se conserva.
 */
export function venueSportLabel(sport: string | null | undefined): string {
  const slug = sport?.trim();
  if (!slug) return '';
  return (
    ESTABLISHMENT_SPORT_LABELS[
      slug as keyof typeof ESTABLISHMENT_SPORT_LABELS
    ] ?? slug
  );
}
