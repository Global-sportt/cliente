import type { Booking } from '../api/venue';

/**
 * Actividad reciente del tablero.
 *
 * La API no expone un feed de eventos: se deriva de las reservas que el dueño
 * ya puede leer. Cada reserva aporta su creación y, si se canceló, la
 * cancelación. No se inventan eventos de módulos que aún no existen.
 */

export type ActivityKind = 'booking' | 'cancelled';

export interface ActivitySpace {
  id: string;
  name: string;
}

export interface ActivityVenue {
  id: string;
  name: string;
  bookings: Booking[];
  spaces: ActivitySpace[];
}

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  title: string;
  venue: string;
  at: string;
}

export function buildActivityFeed(
  venues: ActivityVenue[],
  limit = 4,
): ActivityItem[] {
  const items: ActivityItem[] = [];

  for (const venue of venues) {
    const spaceNames = new Map(venue.spaces.map((space) => [space.id, space.name]));

    for (const booking of venue.bookings) {
      const space = spaceNames.get(booking.spaceId) ?? 'una cancha';

      items.push({
        id: `${booking.id}:created`,
        kind: 'booking',
        title: `Nueva reserva en ${space}`,
        venue: venue.name,
        at: booking.createdAt,
      });

      if (booking.status === 'cancelled') {
        items.push({
          id: `${booking.id}:cancelled`,
          kind: 'cancelled',
          title: `Se canceló una reserva en ${space}`,
          venue: venue.name,
          at: booking.updatedAt,
        });
      }
    }
  }

  return items
    .sort((left, right) => Date.parse(right.at) - Date.parse(left.at))
    .slice(0, Math.max(0, limit));
}

/** Tiempo relativo corto, en español, sin depender de una librería. */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';

  const diff = now.getTime() - then;
  if (diff < 0) return 'Ahora';

  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'Hace un momento';
  if (minutes < 60) return `Hace ${minutes} min`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;

  const days = Math.floor(hours / 24);
  if (days === 1) return 'Ayer';
  if (days < 30) return `Hace ${days} días`;

  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(then));
}
