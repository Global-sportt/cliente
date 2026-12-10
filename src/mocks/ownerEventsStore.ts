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
 *
 * Cada evento vive en su propia clave de localStorage. Así dos pestañas que
 * crean eventos distintos no compiten por un mismo documento y ninguna borra
 * lo que la otra guardó. Los lectores se refrescan con el evento `storage`.
 */

const LEGACY_STORAGE_KEY = 'globalsport.owner-events.v1';
const STORAGE_PREFIX = 'globalsport.owner-events.v2';
const EVENT_KEY_PREFIX = `${STORAGE_PREFIX}.event.`;
const SEEDED_KEY_PREFIX = `${STORAGE_PREFIX}.seeded.`;
/** Bajas persistidas: cualquier instancia las respeta al migrar la v1. */
const REMOVED_KEY_PREFIX = `${STORAGE_PREFIX}.removed.`;
/** Marca de migración: 'pending' mientras se copia, 'done' al terminar. */
const MIGRATED_KEY = `${STORAGE_PREFIX}.migration`;
const MIGRATION_PENDING = 'pending';
const MIGRATION_DONE = 'done';

interface OwnerEventsState {
  events: OwnerEvent[];
  seeded: string[];
}

let state: OwnerEventsState = { events: [], seeded: [] };
let loaded = false;
let version = 0;
let listening = false;
const listeners = new Set<() => void>();

/**
 * Cambios que el almacenamiento rechazó (cuota llena, modo privado). Viven en
 * memoria y se vuelven a aplicar en cada refresco; sin esto, la siguiente
 * lectura desde `localStorage` los descartaría y el diálogo habría anunciado
 * un éxito que la UI pierde en el acto.
 */
const unsavedEvents = new Map<string, OwnerEvent>();
const removedEvents = new Set<string>();
const unsavedSeeds = new Set<string>();

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function parseEvent(raw: string | null): OwnerEvent | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<OwnerEvent>;
    return typeof parsed.id === 'string' && typeof parsed.establishmentId === 'string'
      ? (parsed as OwnerEvent)
      : null;
  } catch {
    return null;
  }
}

/** Migra el documento único de la v1 a una clave por evento. */
function migrateLegacy(store: Storage): OwnerEventsState {
  const empty: OwnerEventsState = { events: [], seeded: [] };
  const raw = store.getItem(LEGACY_STORAGE_KEY);
  const alreadyDone = store.getItem(MIGRATED_KEY) === MIGRATION_DONE;

  if (!raw) {
    claimMigration(store, MIGRATION_DONE);
    return empty;
  }

  let parsed: Partial<OwnerEventsState>;
  try {
    parsed = JSON.parse(raw) as Partial<OwnerEventsState>;
  } catch {
    return empty;
  }

  const events = Array.isArray(parsed.events) ? parsed.events : [];
  const seeded = Array.isArray(parsed.seeded) ? parsed.seeded : [];

  // Con la migración ya hecha, un documento v1 solo puede venir de una pestaña
  // antigua: se copian sus eventos nuevos (los que no tengan baja registrada)
  // en vez de borrarlo sin leerlo. Sin este paso se perderían esos datos.
  if (alreadyDone) {
    const copied = copyLegacyEntries(store, raw, events, seeded);
    // Si la copia falla, los eventos siguen visibles en memoria y se reintenta.
    return copied ?? { events, seeded };
  }

  // 'pending': reclama la copia sin darla por hecha. Si una escritura falla,
  // la marca sigue pendiente y la v1 se conserva para reintentar; darla por
  // 'done' antes de copiar perdería la única copia de los eventos.
  claimMigration(store, MIGRATION_PENDING);
  const copied = copyLegacyEntries(store, raw, events, seeded);
  if (!copied) return { events, seeded };

  claimMigration(store, MIGRATION_DONE);
  return copied;
}

/**
 * Copia los eventos y siembras que aún no tienen baja registrada y retira la
 * v1 solo si nadie la cambió mientras se copiaba. Devuelve `null` si la
 * escritura falla, para que el llamador reintente.
 */
function copyLegacyEntries(
  store: Storage,
  raw: string,
  events: OwnerEvent[],
  seeded: string[],
): OwnerEventsState | null {
  try {
    events.forEach((event) => {
      if (event && typeof event.id === 'string' && !removedEvents.has(event.id)) {
        store.setItem(`${EVENT_KEY_PREFIX}${event.id}`, JSON.stringify(event));
      }
    });
    seeded.forEach((id) => {
      if (typeof id === 'string') store.setItem(`${SEEDED_KEY_PREFIX}${id}`, '1');
    });
    // Si otra pestaña v1 escribió durante la copia, se conserva el documento
    // para que el siguiente refresco recoja lo nuevo en vez de perderlo.
    if (store.getItem(LEGACY_STORAGE_KEY) === raw) {
      store.removeItem(LEGACY_STORAGE_KEY);
    }
  } catch {
    // Copia incompleta: la v1 queda intacta para el siguiente refresco.
    return null;
  }
  return { events, seeded };
}

/** Marca el estado de la migración; si no cabe en el almacenamiento, se sigue. */
function claimMigration(store: Storage, value: string): void {
  try {
    store.setItem(MIGRATED_KEY, value);
  } catch {
    // Cuota llena: la migración avanza igual y se reintenta en otro refresco.
  }
}

function readStorage(): OwnerEventsState | null {
  const store = storage();
  if (!store) return null;
  try {
    const events: OwnerEvent[] = [];
    const seeded: string[] = [];
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index);
      if (!key) continue;
      if (key.startsWith(EVENT_KEY_PREFIX)) {
        const event = parseEvent(store.getItem(key));
        if (event) events.push(event);
      } else if (key.startsWith(SEEDED_KEY_PREFIX)) {
        seeded.push(key.slice(SEEDED_KEY_PREFIX.length));
      } else if (key.startsWith(REMOVED_KEY_PREFIX)) {
        removedEvents.add(key.slice(REMOVED_KEY_PREFIX.length));
      }
    }
    const migrationState = store.getItem(MIGRATED_KEY);
    const lateLegacy = store.getItem(LEGACY_STORAGE_KEY) !== null;
    const empty = events.length === 0 && seeded.length === 0;
    // Se migra también con datos v2 si la copia quedó a medias ('pending') o si
    // una pestaña antigua dejó un documento v1 después de terminar ('done').
    if (empty || migrationState === MIGRATION_PENDING || lateLegacy) {
      const migrated = migrateLegacy(store);
      if (empty) return migrated;
      const byId = new Map(events.map((event) => [event.id, event]));
      migrated.events.forEach((event) => {
        if (!removedEvents.has(event.id)) byId.set(event.id, event);
      });
      const seededSet = new Set([...seeded, ...migrated.seeded]);
      return { events: [...byId.values()], seeded: [...seededSet] };
    }
    return { events, seeded };
  } catch {
    return null;
  }
}

/** Combina lo persistido con los cambios que aún no pudieron guardarse. */
function mergePending(stored: OwnerEventsState): OwnerEventsState {
  if (unsavedEvents.size === 0 && removedEvents.size === 0 && unsavedSeeds.size === 0) {
    return stored;
  }
  const events = new Map(stored.events.map((event) => [event.id, event]));
  unsavedEvents.forEach((event, id) => events.set(id, event));
  removedEvents.forEach((id) => events.delete(id));
  const seeded = new Set(stored.seeded);
  unsavedSeeds.forEach((id) => seeded.add(id));
  return { events: [...events.values()], seeded: [...seeded] };
}

/** Reintenta las escrituras que antes rechazó el almacenamiento. */
function flushPending(store: Storage): void {
  if (unsavedEvents.size === 0 && removedEvents.size === 0 && unsavedSeeds.size === 0) return;
  unsavedEvents.forEach((event, id) => {
    try {
      store.setItem(`${EVENT_KEY_PREFIX}${id}`, JSON.stringify(event));
      unsavedEvents.delete(id);
    } catch {
      // Sigue pendiente para el próximo refresco.
    }
  });
  removedEvents.forEach((id) => {
    try {
      store.removeItem(`${EVENT_KEY_PREFIX}${id}`);
    } catch {
      // Sigue pendiente para el próximo refresco.
    }
  });
  unsavedSeeds.forEach((id) => {
    try {
      store.setItem(`${SEEDED_KEY_PREFIX}${id}`, '1');
      unsavedSeeds.delete(id);
    } catch {
      // Sigue pendiente para el próximo refresco.
    }
  });
}

function refresh(): void {
  const stored = readStorage();
  if (!stored) return;
  state = mergePending(stored);
  const store = storage();
  if (store) flushPending(store);
}

function load(): void {
  if (!loaded) {
    loaded = true;
    refresh();
  }
  ensureStorageListener();
}

function emit(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

function persistEvent(event: OwnerEvent): void {
  const store = storage();
  if (!store) {
    unsavedEvents.set(event.id, event);
    return;
  }
  try {
    store.setItem(`${EVENT_KEY_PREFIX}${event.id}`, JSON.stringify(event));
    unsavedEvents.delete(event.id);
    removedEvents.delete(event.id);
  } catch {
    // Cuota llena o modo privado: la demo sigue en memoria.
    unsavedEvents.set(event.id, event);
  }
}

function persistSeeded(establishmentId: string): void {
  const store = storage();
  if (!store) {
    unsavedSeeds.add(establishmentId);
    return;
  }
  try {
    store.setItem(`${SEEDED_KEY_PREFIX}${establishmentId}`, '1');
    unsavedSeeds.delete(establishmentId);
  } catch {
    // Cuota llena o modo privado: la siembra sigue en memoria.
    unsavedSeeds.add(establishmentId);
  }
}

function removeEventKey(id: string): boolean {
  unsavedEvents.delete(id);
  removedEvents.add(id);
  const store = storage();
  if (!store) return false;
  // La baja se persiste antes de tocar la clave: mientras exista un documento
  // v1 (migración pendiente o pestaña antigua) puede reintroducir el evento.
  const marked = persistRemoval(store, id);
  let removed = false;
  try {
    store.removeItem(`${EVENT_KEY_PREFIX}${id}`);
    removed = true;
  } catch {
    // Almacenamiento bloqueado: la baja sigue en memoria y se reintenta.
  }
  // La marca queda permanentemente en `removedEvents`, así que una copia
  // posterior de la v1 tampoco la resucita. Sin marca persistida la baja no es
  // durable: una pestaña antigua podría reintroducir el evento desde la v1.
  return marked && removed;
}

/** Guarda la marca de baja; devuelve si quedó persistida. */
function persistRemoval(store: Storage, id: string): boolean {
  try {
    store.setItem(`${REMOVED_KEY_PREFIX}${id}`, '1');
    return true;
  } catch {
    // Cuota llena: la baja sigue en memoria.
    return false;
  }
}

/** Otra pestaña cambió el almacenamiento: refresca la copia local. */
function onStorage(event: StorageEvent): void {
  if (event.key === null) {
    // Otra pestaña vació el almacenamiento: los pendientes de esta pestaña se
    // descartan para no reescribir lo que allí se acaba de borrar.
    unsavedEvents.clear();
    removedEvents.clear();
    unsavedSeeds.clear();
    refresh();
    emit();
    return;
  }
  if (!event.key.startsWith(STORAGE_PREFIX) && event.key !== LEGACY_STORAGE_KEY) return;
  refresh();
  emit();
}

function ensureStorageListener(): void {
  if (listening || typeof window === 'undefined') return;
  window.addEventListener('storage', onStorage);
  listening = true;
}

export function subscribeOwnerEvents(listener: () => void): () => void {
  load();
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
  unsavedEvents.clear();
  removedEvents.clear();
  unsavedSeeds.clear();
  const store = storage();
  if (store) {
    try {
      const keys: string[] = [];
      for (let index = 0; index < store.length; index += 1) {
        const key = store.key(index);
        if (key && (key.startsWith(STORAGE_PREFIX) || key === LEGACY_STORAGE_KEY)) {
          keys.push(key);
        }
      }
      keys.forEach((key) => store.removeItem(key));
    } catch {
      // Almacenamiento bloqueado: la demo vive solo en memoria.
    }
  }
  emit();
}

function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Entropía de respaldo cuando `crypto.randomUUID` no está disponible (por
 * ejemplo, fuera de un contexto seguro). `getRandomValues` sí suele existir.
 * Si tampoco hay Web Crypto, se usa tiempo de alta resolución y una secuencia
 * local: los IDs solo necesitan ser únicos, no impredecibles.
 */
let fallbackSequence = 0;

function fallbackToken(): string {
  fallbackSequence += 1;
  const origin =
    typeof performance !== 'undefined' && typeof performance.timeOrigin === 'number'
      ? performance.timeOrigin
      : Date.now();
  return `${origin.toString(36)}${fallbackSequence.toString(36)}`;
}

function randomToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  return fallbackToken();
}

const TAB_TOKEN = randomToken();

function newId(): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${version.toString(36)}-${TAB_TOKEN}-${randomToken()}`;
  return `event:${uuid}`;
}

export function isOwnerEventsSeeded(establishmentId: string): boolean {
  load();
  return state.seeded.includes(establishmentId);
}

/** Siembra dos eventos de demostración una sola vez por sede. */
export function ensureOwnerEvents(establishmentId: string, today: string): void {
  load();
  refresh();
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

  state = {
    events: [...state.events, ...seed],
    seeded: [...state.seeded, establishmentId],
  };
  seed.forEach(persistEvent);
  persistSeeded(establishmentId);
  emit();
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
  refresh();
  const now = nowIso();
  const event: OwnerEvent = {
    ...input,
    title: input.title.trim(),
    notes: input.notes.trim(),
    id: newId(),
    createdAt: now,
    updatedAt: now,
  };
  state = { ...state, events: [event, ...state.events] };
  persistEvent(event);
  emit();
  return event;
}

export function removeEvent(id: string): boolean {
  load();
  refresh();
  state = { ...state, events: state.events.filter((event) => event.id !== id) };
  const persisted = removeEventKey(id);
  emit();
  return persisted;
}
