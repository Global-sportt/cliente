import {
  ownerEstablishmentSchema,
  type OwnerEstablishmentValues,
} from './schemas';

/**
 * Borrador del alta de sede.
 *
 * Solo guarda los datos públicos de la sede (nombre, slug, zona, moneda y
 * llave). Nunca persiste cédula, correo ni contraseña: esos campos viven en el
 * formulario y se pierden al recargar, a propósito.
 *
 * Sin sesión vive en la clave anónima: es el traspaso intencional que sobrevive
 * al login. Con sesión vive en una clave por cuenta, de modo que los datos de
 * un alta autenticada de una cuenta nunca se muestren ni se reenvíen a otra
 * que use la misma pestaña.
 */
export const ONBOARDING_DRAFT_KEY = 'globalsport.onboarding.establishment.v1';

export const ONBOARDING_OWNER_DRAFT_PREFIX = `${ONBOARDING_DRAFT_KEY}.owner.`;

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function draftStorage(): DraftStorage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage;
  } catch {
    // El navegador puede bloquear el almacenamiento (modo privado, políticas).
    return null;
  }
}

function draftKey(ownerUserId?: string | null): string {
  return ownerUserId
    ? `${ONBOARDING_OWNER_DRAFT_PREFIX}${ownerUserId}`
    : ONBOARDING_DRAFT_KEY;
}

function readDraftAt(
  storage: DraftStorage,
  key: string,
): OwnerEstablishmentValues | null {
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed = ownerEstablishmentSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeDraftAt(
  storage: DraftStorage,
  key: string,
  values: OwnerEstablishmentValues,
): OwnerEstablishmentValues {
  const normalized = ownerEstablishmentSchema.parse(values);
  try {
    storage.setItem(key, JSON.stringify(normalized));
  } catch {
    /* sin almacenamiento el wizard sigue funcionando en memoria */
  }
  return normalized;
}

function removeDraftAt(storage: DraftStorage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    /* nada que limpiar */
  }
}

/**
 * Copia en memoria del borrador de una cuenta cuando el navegador rechaza
 * persistirlo (cuota llena o política). Vive atada al id del dueño que lo
 * adoptó: nunca se lee desde una clave anónima, así que otra cuenta de la
 * misma pestaña no puede heredarla. Se descarta en cuanto la copia se guarda
 * de verdad o el dueño limpia su borrador.
 */
const unpersistedOwnerDrafts = new Map<string, OwnerEstablishmentValues>();

/** Devuelve el borrador solo si sigue siendo una sede válida. */
export function readEstablishmentDraft(
  ownerUserId?: string | null,
): OwnerEstablishmentValues | null {
  const storage = draftStorage();
  if (!ownerUserId) {
    return storage ? readDraftAt(storage, ONBOARDING_DRAFT_KEY) : null;
  }
  const backup = unpersistedOwnerDrafts.get(ownerUserId) ?? null;
  if (!storage) return backup;
  return readDraftAt(storage, draftKey(ownerUserId)) ?? backup;
}

/** Guarda y devuelve el borrador normalizado; descarta claves desconocidas. */
export function saveEstablishmentDraft(
  values: OwnerEstablishmentValues,
  ownerUserId?: string | null,
): OwnerEstablishmentValues {
  const storage = draftStorage();
  if (!storage) return ownerEstablishmentSchema.parse(values);
  const key = draftKey(ownerUserId);
  const saved = writeDraftAt(storage, key, values);
  if (ownerUserId) {
    // Si esta vez sí se persistió, la copia de emergencia ya no hace falta;
    // si el navegador vuelve a rechazarla, se conserva la última versión.
    if (readDraftAt(storage, key)) unpersistedOwnerDrafts.delete(ownerUserId);
    else unpersistedOwnerDrafts.set(ownerUserId, saved);
  }
  return saved;
}

export function clearEstablishmentDraft(ownerUserId?: string | null): void {
  if (ownerUserId) unpersistedOwnerDrafts.delete(ownerUserId);
  const storage = draftStorage();
  if (!storage) return;
  removeDraftAt(storage, draftKey(ownerUserId));
}

/**
 * Borra el borrador solo si sigue guardado exactamente lo que se envió: una
 * respuesta que llega tarde no puede borrar un borrador nuevo del usuario.
 *
 * Cubre también la copia en memoria de una cuenta cuyo navegador rechazó la
 * escritura (cuota llena): al confirmarse el alta esa copia también se
 * descarta, para que un submit posterior de la misma cuenta no la recupere.
 */
export function clearEstablishmentDraftIfCurrent(
  values: OwnerEstablishmentValues,
  ownerUserId?: string | null,
): void {
  const storage = draftStorage();
  const key = draftKey(ownerUserId);
  const stored = storage ? readDraftAt(storage, key) : null;
  const backup = ownerUserId
    ? (unpersistedOwnerDrafts.get(ownerUserId) ?? null)
    : null;
  const current = stored ?? backup;
  if (!current) return;
  const submitted = ownerEstablishmentSchema.parse(values);
  if (JSON.stringify(current) !== JSON.stringify(submitted)) return;
  if (ownerUserId) unpersistedOwnerDrafts.delete(ownerUserId);
  if (storage) removeDraftAt(storage, key);
}

/**
 * Primer borrador de la cuenta autenticada.
 *
 * Consume el borrador anónimo — el traspaso intencional tras iniciar sesión — y
 * lo mueve a la clave de la cuenta. Protecciones:
 *
 * - El traspaso se consume siempre, también cuando la escritura por cuenta
 *   falla (cuota llena o política): dejarlo en la clave anónima lo expondría a
 *   otra cuenta que use la misma pestaña. En ese caso la copia queda en memoria
 *   atada a esta cuenta, que la recupera aunque el fallo persista.
 * - Si la cuenta ya tenía su propio borrador, ese se conserva y no se pisa con
 *   el de un alta anterior; el traspaso se consume para que otra cuenta en la
 *   misma pestaña no lo herede.
 */
export function adoptEstablishmentDraft(
  ownerUserId: string,
): OwnerEstablishmentValues | null {
  const storage = draftStorage();
  const ownKey = draftKey(ownerUserId);
  const storedOwn = storage ? readDraftAt(storage, ownKey) : null;
  const own = storedOwn ?? unpersistedOwnerDrafts.get(ownerUserId) ?? null;
  const anonymous = storage ? readDraftAt(storage, ONBOARDING_DRAFT_KEY) : null;

  if (!anonymous || !storage) return own;
  if (own) {
    removeDraftAt(storage, ONBOARDING_DRAFT_KEY);
    return own;
  }

  const adopted = writeDraftAt(storage, ownKey, anonymous);
  removeDraftAt(storage, ONBOARDING_DRAFT_KEY);
  if (readDraftAt(storage, ownKey)) {
    unpersistedOwnerDrafts.delete(ownerUserId);
  } else {
    unpersistedOwnerDrafts.set(ownerUserId, adopted);
  }
  return adopted;
}
