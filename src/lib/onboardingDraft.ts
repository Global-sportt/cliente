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

/** Devuelve el borrador solo si sigue siendo una sede válida. */
export function readEstablishmentDraft(
  ownerUserId?: string | null,
): OwnerEstablishmentValues | null {
  const storage = draftStorage();
  if (!storage) return null;
  return readDraftAt(storage, draftKey(ownerUserId));
}

/** Guarda y devuelve el borrador normalizado; descarta claves desconocidas. */
export function saveEstablishmentDraft(
  values: OwnerEstablishmentValues,
  ownerUserId?: string | null,
): OwnerEstablishmentValues {
  const storage = draftStorage();
  if (!storage) return ownerEstablishmentSchema.parse(values);
  return writeDraftAt(storage, draftKey(ownerUserId), values);
}

export function clearEstablishmentDraft(ownerUserId?: string | null): void {
  const storage = draftStorage();
  if (!storage) return;
  removeDraftAt(storage, draftKey(ownerUserId));
}

/**
 * Borra el borrador solo si sigue guardado exactamente lo que se envió: una
 * respuesta que llega tarde no puede borrar un borrador nuevo del usuario.
 */
export function clearEstablishmentDraftIfCurrent(
  values: OwnerEstablishmentValues,
  ownerUserId?: string | null,
): void {
  const storage = draftStorage();
  if (!storage) return;
  const key = draftKey(ownerUserId);
  const stored = readDraftAt(storage, key);
  if (!stored) return;
  const submitted = ownerEstablishmentSchema.parse(values);
  if (JSON.stringify(stored) !== JSON.stringify(submitted)) return;
  removeDraftAt(storage, key);
}

/**
 * Primer borrador de la cuenta autenticada.
 *
 * Consume el borrador anónimo — el traspaso intencional tras iniciar sesión — y
 * lo mueve a la clave de la cuenta. Dos protecciones:
 *
 * - El traspaso se borra solo cuando la copia de la cuenta quedó realmente
 *   guardada: si el navegador rechaza la escritura, el borrador sigue en la
 *   clave anónima en vez de perderse.
 * - Si la cuenta ya tenía su propio borrador, ese se conserva y no se pisa con
 *   el de un alta anterior; el traspaso se consume para que otra cuenta en la
 *   misma pestaña no lo herede.
 */
export function adoptEstablishmentDraft(
  ownerUserId: string,
): OwnerEstablishmentValues | null {
  const storage = draftStorage();
  if (!storage) return null;

  const ownKey = draftKey(ownerUserId);
  const own = readDraftAt(storage, ownKey);
  const anonymous = readDraftAt(storage, ONBOARDING_DRAFT_KEY);

  if (!anonymous) return own;
  if (own) {
    removeDraftAt(storage, ONBOARDING_DRAFT_KEY);
    return own;
  }

  const adopted = writeDraftAt(storage, ownKey, anonymous);
  if (!readDraftAt(storage, ownKey)) return adopted;
  removeDraftAt(storage, ONBOARDING_DRAFT_KEY);
  return adopted;
}
