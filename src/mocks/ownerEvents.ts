export type OwnerEventKind = 'event' | 'block';

export const EVENT_KIND_LABEL: Record<OwnerEventKind, string> = {
  event: 'Evento',
  block: 'Bloqueo',
};

/**
 * Evento del dueño para organizar el horario de la sede: un torneo, una
 * clínica, mantenimiento o un bloqueo de cancha. No cobra ni reserva cupos;
 * convive con las reservas en el calendario.
 */
export interface OwnerEvent {
  id: string;
  establishmentId: string;
  /** null = toda la sede. */
  spaceId: string | null;
  title: string;
  /** Día local de la sede (`YYYY-MM-DD`). */
  date: string;
  /** Hora local de la sede (`HH:MM`). */
  startsAt: string;
  /** Hora local de la sede (`HH:MM`). */
  endsAt: string;
  notes: string;
  kind: OwnerEventKind;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerEventDraft {
  spaceId: string | null;
  title: string;
  date: string;
  startsAt: string;
  endsAt: string;
  notes: string;
  kind: OwnerEventKind;
}

export type EventFieldErrors = Partial<
  Record<'title' | 'date' | 'startsAt' | 'endsAt' | 'notes', string>
>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isDateKey(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function shiftDateKey(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function validateEventDraft(draft: OwnerEventDraft): EventFieldErrors {
  const errors: EventFieldErrors = {};
  const title = draft.title.trim();

  if (title.length < 3 || title.length > 70) {
    errors.title = 'Escribe un título de 3 a 70 caracteres.';
  }
  if (!isDateKey(draft.date)) {
    errors.date = 'Elige una fecha válida.';
  }
  if (!TIME_PATTERN.test(draft.startsAt)) {
    errors.startsAt = 'Escribe una hora de inicio válida.';
  }
  if (!TIME_PATTERN.test(draft.endsAt)) {
    errors.endsAt = 'Escribe una hora de fin válida.';
  }
  if (!errors.startsAt && !errors.endsAt && draft.endsAt <= draft.startsAt) {
    errors.endsAt = 'La hora de fin debe ser posterior al inicio.';
  }
  if (draft.notes.trim().length > 160) {
    errors.notes = 'Máximo 160 caracteres.';
  }
  return errors;
}

/** `HH:MM` → minutos desde medianoche; `null` si no es una hora válida. */
export function timeToMinutes(value: string): number | null {
  if (!TIME_PATTERN.test(value)) return null;
  const [hourText, minuteText] = value.split(':');
  return Number(hourText) * 60 + Number(minuteText);
}

/**
 * Duración de un evento con inicio y fin propios. `null` cuando el rango no
 * es válido (fin igual o anterior al inicio): el formulario lo marca como
 * error y el listado no inventa una duración.
 */
export function eventDurationMinutes(
  event: Pick<OwnerEvent, 'startsAt' | 'endsAt'>,
): number | null {
  const start = timeToMinutes(event.startsAt);
  const end = timeToMinutes(event.endsAt);
  if (start === null || end === null || end <= start) return null;
  return end - start;
}

/** `90` → `1 h 30 min`; `60` → `1 h`; `45` → `45 min`. */
export function formatEventDuration(minutes: number | null): string {
  if (minutes === null || !Number.isInteger(minutes) || minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours > 0 && rest > 0) return `${hours} h ${rest} min`;
  if (hours > 0) return `${hours} h`;
  return `${rest} min`;
}

export function eventDurationLabel(
  event: Pick<OwnerEvent, 'startsAt' | 'endsAt'>,
): string {
  return formatEventDuration(eventDurationMinutes(event));
}

/** `18:30` → `6:30 p. m.` (hora local de la sede, sin convertir zonas). */
export function formatEventTime(value: string): string {
  const [hourText, minuteText] = value.split(':');
  const hour = Number(hourText);
  if (!Number.isFinite(hour) || minuteText === undefined) return value;
  const suffix = hour < 12 ? 'a. m.' : 'p. m.';
  const display = hour % 12 || 12;
  return `${display}:${minuteText} ${suffix}`;
}

export function eventRange(event: Pick<OwnerEvent, 'startsAt' | 'endsAt'>): string {
  return `${formatEventTime(event.startsAt)} – ${formatEventTime(event.endsAt)}`;
}

export function eventsOnDate(events: readonly OwnerEvent[], date: string): OwnerEvent[] {
  return events
    .filter((event) => event.date === date)
    .sort(
      (left, right) =>
        left.startsAt.localeCompare(right.startsAt) ||
        left.createdAt.localeCompare(right.createdAt),
    );
}

/** Eventos propios de una cancha; los globales (spaceId null) se listan aparte. */
export function eventsForSpace(
  dayEvents: readonly OwnerEvent[],
  spaceId: string,
): OwnerEvent[] {
  return dayEvents.filter((event) => event.spaceId === spaceId);
}

export function globalEvents(dayEvents: readonly OwnerEvent[]): OwnerEvent[] {
  return dayEvents.filter((event) => event.spaceId === null);
}

function overlaps(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA < endB && startB < endA;
}

/**
 * Un evento global choca con cualquier cancha; uno de cancha solo choca con
 * eventos de esa misma cancha o con globales. Las reservas no se consultan
 * aquí: son del servidor y el evento es informativo.
 */
export function findEventConflict(
  events: readonly OwnerEvent[],
  draft: Pick<OwnerEventDraft, 'date' | 'startsAt' | 'endsAt' | 'spaceId'>,
  ignoreId?: string,
): OwnerEvent | null {
  return (
    events.find(
      (event) =>
        event.id !== ignoreId &&
        event.date === draft.date &&
        (event.spaceId === null ||
          draft.spaceId === null ||
          event.spaceId === draft.spaceId) &&
        overlaps(event.startsAt, event.endsAt, draft.startsAt, draft.endsAt),
    ) ?? null
  );
}
