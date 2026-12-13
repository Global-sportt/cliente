import {
  canJoin,
  type Convocatoria,
  type JoinResult,
} from '../public/convocatorias';

/**
 * Persistencia local de convocatorias.
 *
 * MOCK: la API todavía no expone `/convocatorias`. El store guarda solo lo que
 * un jugador lanza desde su propia reserva; no siembra convocatorias de
 * ejemplo para no presentar cupos inventados.
 */

const STORAGE_KEY = 'globalsport.convocatorias.v1';

interface ConvocatoriasState {
  items: Convocatoria[];
}

let state: ConvocatoriasState = { items: [] };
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

function load(): void {
  if (loaded) return;
  loaded = true;
  const store = storage();
  if (!store) return;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<ConvocatoriasState>;
    state = { items: Array.isArray(parsed.items) ? parsed.items : [] };
  } catch {
    state = { items: [] };
  }
}

function commit(next: ConvocatoriasState): void {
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

export function subscribeConvocatorias(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function convocatoriasVersion(): number {
  load();
  return version;
}

/** Solo para pruebas: vuelve al estado vacío y limpia el almacenamiento. */
export function resetConvocatorias(): void {
  state = { items: [] };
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

export interface ConvocatoriaInput {
  establishmentId: string;
  bookingId: string;
  spaceName: string | null;
  startsAt: string;
  description: string;
  slots: number;
  createdByUserId: string;
}

export function listConvocatorias(): Convocatoria[] {
  load();
  return [...state.items].sort((left, right) =>
    left.startsAt.localeCompare(right.startsAt),
  );
}

export function findConvocatoria(id: string): Convocatoria | null {
  load();
  return state.items.find((item) => item.id === id) ?? null;
}

export function findConvocatoriaByBooking(
  bookingId: string,
): Convocatoria | null {
  load();
  return state.items.find((item) => item.bookingId === bookingId) ?? null;
}

function newId(): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${version.toString(36)}`;
  return `convocatoria:${uuid}`;
}

export function launchConvocatoria(input: ConvocatoriaInput): Convocatoria {
  load();
  const item: Convocatoria = {
    ...input,
    description: input.description.trim(),
    id: newId(),
    participants: [],
    createdAt: new Date().toISOString(),
  };
  commit({ items: [...state.items, item] });
  return item;
}

/** Unirse es idempotente por jugador; la transacción real vive en la API. */
export function joinConvocatoria(
  id: string,
  userId: string,
  now: Date = new Date(),
): JoinResult {
  load();
  const item = state.items.find((candidate) => candidate.id === id);
  if (!item) return { ok: false, reason: 'NOT_FOUND' };

  const check = canJoin(item, userId, now);
  if (!check.ok) return check;

  commit({
    items: state.items.map((candidate) =>
      candidate.id === id
        ? { ...candidate, participants: [...candidate.participants, userId] }
        : candidate,
    ),
  });
  return { ok: true };
}
