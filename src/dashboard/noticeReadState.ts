/**
 * Estado local de "leído" de la bandeja de avisos.
 *
 * La API todavía no guarda `readAt`: el aviso es un snapshot y el historial se
 * conserva aunque la sede apague `notifyOwnerOnBooking`. El portal recuerda en
 * este navegador qué avisos abrió cada usuario, por sede, sin borrar ninguno.
 */
const STORAGE_KEY = 'globalsport.notice-read.v1';

type State = Record<string, string[]>;

const listeners = new Set<() => void>();
let snapshot = 0;

function scopeKey(establishmentId: string, userId: string): string {
  return `${userId}@${establishmentId}`;
}

function readState(): State {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const state: State = {};
    for (const [key, value] of Object.entries(parsed as State)) {
      if (Array.isArray(value)) {
        state[key] = value.filter((item): item is string => typeof item === 'string');
      }
    }
    return state;
  } catch {
    return {};
  }
}

function writeState(state: State): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Sin almacenamiento el aviso se abre igual; solo no persiste "leído".
  }
  snapshot += 1;
  for (const listener of listeners) listener();
}

/** Ids de avisos que este usuario ya abrió en esta sede. */
export function readNoticeIds(
  establishmentId: string | null | undefined,
  userId: string | null | undefined,
): Set<string> {
  if (!establishmentId || !userId) return new Set();
  return new Set(readState()[scopeKey(establishmentId, userId)] ?? []);
}

/** Marca un aviso como leído sin borrar el historial. */
export function markNoticeRead(
  establishmentId: string | null | undefined,
  userId: string | null | undefined,
  noticeId: string,
): void {
  if (!establishmentId || !userId || !noticeId) return;
  const state = readState();
  const key = scopeKey(establishmentId, userId);
  const current = new Set(state[key] ?? []);
  if (current.has(noticeId)) return;
  current.add(noticeId);
  state[key] = [...current];
  writeState(state);
}

export function subscribeNoticeRead(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function noticeReadSnapshot(): number {
  return snapshot;
}
