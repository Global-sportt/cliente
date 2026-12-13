import type { PublicEvent } from '../api/publicEvents';
import { formatEventMoment } from '../eventos/model';

/**
 * Reglas de presentación del listado y la ficha públicos de eventos (m3ah).
 *
 * Son funciones puras para poder probarlas: la API decide cupos, fechas y si
 * la inscripción está abierta; aquí solo se traduce a texto y a destinos. La
 * ficha pública nunca reemplaza el portal autenticado de eventos: el CTA lleva
 * a ese flujo real cuando hay sesión.
 */

/** Ruta pública; no colisiona con el portal autenticado `/eventos`. */
export const PUBLIC_EVENTS_PATH = '/eventos-publicos';

export function publicEventPath(eventId: string): string {
  return `${PUBLIC_EVENTS_PATH}/${encodeURIComponent(eventId)}`;
}

/** Ruta del portal autenticado donde se completa la inscripción real. */
export function registrationPath(eventId: string): string {
  return `/eventos/${encodeURIComponent(eventId)}`;
}

export function eventScheduleLabel(
  startsAt: string | null,
  endsAt: string | null,
): string {
  if (!startsAt && !endsAt) return 'La sede aún no publica la fecha';
  if (!startsAt) return `Cierra ${formatEventMoment(endsAt)}`;
  if (!endsAt || endsAt === startsAt) return formatEventMoment(startsAt);
  return `${formatEventMoment(startsAt)} → ${formatEventMoment(endsAt)}`;
}

export function eventSlotsLabel(remainingSlots: number | null): string {
  if (remainingSlots === null) return 'La sede no publica cupos disponibles';
  if (remainingSlots === 0) return 'Sin cupos disponibles';
  if (remainingSlots === 1) return '1 cupo disponible';
  return `${remainingSlots} cupos disponibles`;
}

export function eventRegistrationLabel(
  registrationOpen: boolean,
  remainingSlots: number | null,
): string {
  if (!registrationOpen) return 'Inscripción cerrada';
  if (remainingSlots === 0) return 'Inscripción cerrada por falta de cupos';
  return 'Inscripción abierta';
}

export interface PublicEventLoginState {
  from: string;
}

export type PublicEventCta =
  | { kind: 'login'; label: string; to: string; state: PublicEventLoginState }
  | { kind: 'register'; label: string; to: string }
  | { kind: 'closed'; label: string; to: null };

/**
 * Destino del CTA principal. Sin sesión se pide login guardando el evento como
 * destino; con sesión se enlaza el flujo real de inscripción del portal. Si la
 * API dice que la inscripción está cerrada o no quedan cupos, no se ofrece una
 * acción que el servidor rechazaría.
 */
export function publicEventCta(
  event: Pick<PublicEvent, 'id' | 'registrationOpen' | 'remainingSlots'>,
  authenticated: boolean,
): PublicEventCta {
  const path = publicEventPath(event.id);

  if (!event.registrationOpen) {
    return { kind: 'closed', label: 'Inscripción cerrada', to: null };
  }
  if (event.remainingSlots === 0) {
    return { kind: 'closed', label: 'Sin cupos disponibles', to: null };
  }
  if (!authenticated) {
    return {
      kind: 'login',
      label: 'Inicia sesión para inscribirte',
      to: '/login',
      state: { from: path },
    };
  }
  return { kind: 'register', label: 'Inscribirme', to: registrationPath(event.id) };
}

export interface PublicEventFilterValues {
  city: string;
  sport: string;
}

/** Lee `city` y `sport` de la URL; valores vacíos significan «todos». */
export function readEventFilters(params: URLSearchParams): PublicEventFilterValues {
  return {
    city: params.get('city')?.trim() ?? '',
    sport: params.get('sport')?.trim() ?? '',
  };
}

/**
 * Opciones del selector: las facetas del listado más el valor activo de la URL,
 * para que un enlace compartido muestre su filtro aunque ya no aparezca en las
 * primeras páginas.
 */
export function eventFilterOptions(options: string[], current: string): string[] {
  const unique = [...new Set(options.filter((option) => option.trim()))];
  if (current && !unique.includes(current)) unique.unshift(current);
  return unique;
}
