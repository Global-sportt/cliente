import {
  shiftDateKey,
  type OwnerEvent,
  type OwnerEventDraft,
} from './ownerEvents';

/**
 * Persistencia local de los eventos del dueño.
 *
 * MOCK: la API todavía no tiene un módulo de eventos de agenda. Este store
 * permite crear y borrar eventos por sede; cuando exista el contrato, cada
 * función se reemplaza por su llamada HTTP y la página no cambia.
 */

const STORAGE_KEY = 'globalsport.owner-events.v1';

interface OwnerEventsState {
  events: OwnerEvent[];
  seeded: string[];
}

let state: OwnerEventsState = { events: [], seeded: [] };
let loaded = false;
let version = 0;
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readStorage(): OwnerEventsState | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OwnerEventsState>;
    return {
      events: Array.isArray(parsed.events) ? parsed.events : [],
      seeded: Array.isArray(parsed.seeded) ? parsed.seeded : [],
    };
  } catch {
    return null;
  }
}

function load(): void {
  if (loaded) return;
  loaded = true;
  state = readStorage() ?? { events: [], seeded: [] };
}

function commit(next: OwnerEventsState): void {
  state = next;
  version += 1;
  const store = storage();
  if (store) {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Cuota llena o modo privado: la demo sigue en memoria.
    }
  }
  listeners.forEach((listener) => listener());
}

export function subscribeOwnerEvents(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function ownerEventsVersion(): number {
  load();
  return version;
}

/** Solo para pruebas: vuelve al estado vacío y limpia el almacenamiento. */
export function resetOwnerEvents(): void {
  state = { events: [], seeded: [] };
  loaded = true;
  version += 1;
  const store = storage();
  if (store) {
    try {
      store.removeItem(STORAGE_KEY);
    } catch {
      // Almacenamiento bloqueado: la demo vive solo en memoria.
    }
  }
  listeners.forEach((listener) => listener());
}

function nowIso(): string {
  return new Date().toISOString();
}

function newId(): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${version.toString(36)}`;
  return `event:${uuid}`;
}

export function isOwnerEventsSeeded(establishmentId: string): boolean {
  load();
  return state.seeded.includes(establishmentId);
}

/** Siembra dos eventos de demostración una sola vez por sede. */
export function ensureOwnerEvents(establishmentId: string, today: string): void {
  load();
  if (state.seeded.includes(establishmentId)) return;

  const base = nowIso();
  const seed: OwnerEvent[] = [
    {
      id: `${establishmentId}:event:1`,
      establishmentId,
      spaceId: null,
      title: 'Torneo relámpago',
      date: today,
      startsAt: '18:00',
      endsAt: '20:00',
      notes: 'Inscripciones en recepción. Canchas 1 y 2.',
      kind: 'event',
      createdAt: base,
      updatedAt: base,
    },
    {
      id: `${establishmentId}:event:2`,
      establishmentId,
      spaceId: null,
      title: 'Mantenimiento de cancha',
      date: shiftDateKey(today, 1),
      startsAt: '08:00',
      endsAt: '10:00',
      notes: 'Riego y revisión de redes.',
      kind: 'block',
      createdAt: base,
      updatedAt: base,
    },
  ];

  commit({
    events: [...state.events, ...seed],
    seeded: [...state.seeded, establishmentId],
  });
}

export function listEvents(establishmentId: string): OwnerEvent[] {
  load();
  return state.events
    .filter((event) => event.establishmentId === establishmentId)
    .sort(
      (left, right) =>
        left.date.localeCompare(right.date) ||
        left.startsAt.localeCompare(right.startsAt) ||
        left.createdAt.localeCompare(right.createdAt),
    );
}

export function createEvent(input: OwnerEventDraft & { establishmentId: string }): OwnerEvent {
  load();
  const now = nowIso();
  const event: OwnerEvent = {
    ...input,
    title: input.title.trim(),
    notes: input.notes.trim(),
    id: newId(),
    createdAt: now,
    updatedAt: now,
  };
  commit({ ...state, events: [event, ...state.events] });
  return event;
}

export function removeEvent(id: string): void {
  load();
  commit({ ...state, events: state.events.filter((event) => event.id !== id) });
}
