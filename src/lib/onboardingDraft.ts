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

/**
 * Marca de a quién pertenece el traspaso anónimo ya adoptado. Es la barrera
 * duradera: aunque borrar la clave anónima falle, ninguna otra cuenta la lee.
 */
export const ONBOARDING_DRAFT_CLAIM_KEY = `${ONBOARDING_DRAFT_KEY}.claim`;

/** Respaldo del traspaso que no cupo como borrador principal del dueño. */
export const ONBOARDING_ALTERNATIVE_DRAFT_PREFIX = `${ONBOARDING_DRAFT_KEY}.alternative.`;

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

function alternativeKey(ownerUserId: string): string {
  return `${ONBOARDING_ALTERNATIVE_DRAFT_PREFIX}${ownerUserId}`;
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

/** Compara ya normalizado: el orden de claves del parse es estable. */
function sameDraft(
  left: OwnerEstablishmentValues | null,
  right: OwnerEstablishmentValues,
): boolean {
  return left !== null && JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Copia en memoria del borrador de una cuenta cuando el navegador rechaza
 * persistirlo (cuota llena o política). Vive atada al id del dueño que lo
 * adoptó: nunca se lee desde una clave anónima, así que otra cuenta de la
 * misma pestaña no puede heredarla. Se descarta en cuanto la copia se guarda
 * de verdad o el dueño limpia su borrador.
 */
const unpersistedOwnerDrafts = new Map<string, OwnerEstablishmentValues>();

/**
 * Respaldos del traspaso por cuenta, en orden de llegada. Una cuenta puede
 * recibir varios traspasos (T1 y después T2) sin perder ninguno: cada uno se
 * recupera con `consumeAlternativeDraft` y el anterior sigue disponible.
 *
 * La lista en memoria es la versión más nueva cuando la persistencia falla; una
 * lista vacía es la marca de un respaldo descartado que el almacén no dejó
 * borrar, para que no vuelva a ofrecerse.
 */
const unpersistedAlternativeDrafts = new Map<
  string,
  OwnerEstablishmentValues[]
>();

/**
 * Marca en memoria del traspaso ya adoptado. Es el respaldo cuando ni siquiera
 * se puede escribir la marca duradera (`setItem` por cuota): dentro de esta
 * pestaña el borrador anónimo deja de estar disponible para otra cuenta.
 */
let claimedAnonymousOwner: string | null = null;

function readAnonymousClaim(storage: DraftStorage): string | null {
  if (claimedAnonymousOwner) return claimedAnonymousOwner;
  let raw: string | null;
  try {
    raw = storage.getItem(ONBOARDING_DRAFT_CLAIM_KEY);
  } catch {
    return null;
  }
  return raw ? raw : null;
}

/**
 * Vincula el traspaso a la cuenta ANTES de entregarle los datos. La marca en
 * memoria se escribe primero: si `setItem` también falla, la pestaña igual no
 * le entrega la clave de transferencia a otra cuenta.
 */
function claimAnonymousDraft(storage: DraftStorage, ownerUserId: string): void {
  claimedAnonymousOwner = ownerUserId;
  try {
    storage.setItem(ONBOARDING_DRAFT_CLAIM_KEY, ownerUserId);
  } catch {
    /* la marca en memoria es la barrera mientras viva la pestaña */
  }
}

function releaseAnonymousClaim(storage: DraftStorage | null): void {
  claimedAnonymousOwner = null;
  if (storage) removeDraftAt(storage, ONBOARDING_DRAFT_CLAIM_KEY);
}

/**
 * Borra la clave anónima y solo suelta la marca cuando el borrado se verificó.
 * Si `removeItem` falla (o no hace nada), la marca sigue vigente y bloquea la
 * lectura anónima de cualquier otra cuenta.
 */
function removeAnonymousDraft(storage: DraftStorage): void {
  removeDraftAt(storage, ONBOARDING_DRAFT_KEY);
  try {
    if (storage.getItem(ONBOARDING_DRAFT_KEY) !== null) return;
  } catch {
    // Si tampoco se puede leer, no podemos confirmar que se haya eliminado.
    return;
  }
  releaseAnonymousClaim(storage);
}

function readAlternativesAt(
  storage: DraftStorage,
  key: string,
): OwnerEstablishmentValues[] {
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return [];
  }
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  // Compatibilidad: la primera versión guardaba un único respaldo.
  return (Array.isArray(parsed) ? parsed : [parsed]).flatMap((entry) => {
    const draft = ownerEstablishmentSchema.safeParse(entry);
    return draft.success ? [draft.data] : [];
  });
}

/** Respaldos vigentes de la cuenta: la memoria manda cuando el almacén falló. */
function alternativeDraftsOf(
  storage: DraftStorage | null,
  ownerUserId: string,
): OwnerEstablishmentValues[] {
  const memory = unpersistedAlternativeDrafts.get(ownerUserId);
  if (memory) return memory;
  if (!storage) return [];
  return readAlternativesAt(storage, alternativeKey(ownerUserId));
}

/**
 * Persiste la lista y devuelve si el almacén quedó con exactamente esa versión.
 * Si no, la copia en memoria conserva el estado más nuevo (y una lista vacía
 * impide que un respaldo descartado reaparezca desde el almacén).
 */
function persistAlternatives(
  storage: DraftStorage | null,
  ownerUserId: string,
  values: OwnerEstablishmentValues[],
): boolean {
  const normalized = values.map((value) => ownerEstablishmentSchema.parse(value));
  if (!storage) {
    unpersistedAlternativeDrafts.set(ownerUserId, normalized);
    return false;
  }

  const key = alternativeKey(ownerUserId);
  if (normalized.length === 0) {
    removeDraftAt(storage, key);
  } else {
    try {
      storage.setItem(key, JSON.stringify(normalized));
    } catch {
      /* la copia en memoria conserva la lista */
    }
  }

  const stored = readAlternativesAt(storage, key);
  const persisted =
    stored.length === normalized.length &&
    stored.every((draft, index) => sameDraft(draft, normalized[index]));
  if (persisted) unpersistedAlternativeDrafts.delete(ownerUserId);
  else unpersistedAlternativeDrafts.set(ownerUserId, normalized);
  return persisted;
}

/** Agrega un respaldo al final de la cola, sin duplicar uno idéntico. */
function saveAlternativeDraft(
  storage: DraftStorage | null,
  ownerUserId: string,
  values: OwnerEstablishmentValues,
): boolean {
  const list = alternativeDraftsOf(storage, ownerUserId);
  const normalized = ownerEstablishmentSchema.parse(values);
  if (list.some((draft) => sameDraft(draft, normalized))) {
    return persistAlternatives(storage, ownerUserId, list);
  }
  return persistAlternatives(storage, ownerUserId, [...list, normalized]);
}

/** Devuelve el borrador solo si sigue siendo una sede válida. */
export function readEstablishmentDraft(
  ownerUserId?: string | null,
): OwnerEstablishmentValues | null {
  const storage = draftStorage();
  if (!ownerUserId) {
    if (!storage) return null;
    const claim = readAnonymousClaim(storage);
    return claim ? null : readDraftAt(storage, ONBOARDING_DRAFT_KEY);
  }

  const backup = unpersistedOwnerDrafts.get(ownerUserId) ?? null;
  if (!storage) return backup;
  const own = readDraftAt(storage, draftKey(ownerUserId));
  // La copia en memoria solo existe cuando la escritura falló, así que es más
  // nueva que cualquier versión anterior que haya quedado en el almacén.
  if (backup) return backup;
  if (own) return own;
  // Si la escritura por cuenta falló y la clave anónima no se pudo borrar,
  // la marca dice que ese traspaso es de esta cuenta: se lo devolvemos solo a
  // ella.
  return readAnonymousClaim(storage) === ownerUserId
    ? readDraftAt(storage, ONBOARDING_DRAFT_KEY)
    : null;
}

/** Guarda y devuelve el borrador normalizado; descarta claves desconocidas. */
export function saveEstablishmentDraft(
  values: OwnerEstablishmentValues,
  ownerUserId?: string | null,
): OwnerEstablishmentValues {
  const storage = draftStorage();
  if (!storage) {
    const normalized = ownerEstablishmentSchema.parse(values);
    if (ownerUserId) unpersistedOwnerDrafts.set(ownerUserId, normalized);
    return normalized;
  }
  const key = draftKey(ownerUserId);
  const saved = writeDraftAt(storage, key, values);
  const persisted = readDraftAt(storage, key);

  if (!ownerUserId) {
    // Un anónimo nuevo no pertenece a ninguna cuenta: vuelve a ser traspaso.
    if (sameDraft(persisted, saved)) releaseAnonymousClaim(storage);
    return saved;
  }

  // La escritura pudo fallar: si la copia guardada no es la nueva, la memoria
  // conserva la versión más reciente aunque haya una anterior en el almacén.
  if (sameDraft(persisted, saved)) {
    unpersistedOwnerDrafts.delete(ownerUserId);
  } else {
    unpersistedOwnerDrafts.set(ownerUserId, saved);
  }
  return saved;
}

export function clearEstablishmentDraft(ownerUserId?: string | null): void {
  if (ownerUserId) {
    unpersistedOwnerDrafts.delete(ownerUserId);
    unpersistedAlternativeDrafts.delete(ownerUserId);
  }
  const storage = draftStorage();
  if (!storage) return;
  if (ownerUserId) {
    removeDraftAt(storage, draftKey(ownerUserId));
    removeDraftAt(storage, alternativeKey(ownerUserId));
    return;
  }
  removeAnonymousDraft(storage);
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
  // El respaldo en memoria solo existe cuando la escritura falló, así que es
  // la versión más nueva aunque el almacén tenga una anterior.
  const current = backup ?? stored;
  if (!current) return;
  const submitted = ownerEstablishmentSchema.parse(values);
  if (JSON.stringify(current) !== JSON.stringify(submitted)) return;
  if (ownerUserId) unpersistedOwnerDrafts.delete(ownerUserId);
  if (storage) removeDraftAt(storage, key);
}

/**
 * Respaldo alternativo del traspaso anónimo que no pudo ocupar la clave
 * principal de la cuenta porque esa cuenta ya tenía un borrador propio.
 * Solo lo lee esa cuenta; ninguna otra ni la lectura anónima lo ven.
 */
export function readAlternativeDraft(
  ownerUserId: string,
): OwnerEstablishmentValues | null {
  return alternativeDraftsOf(draftStorage(), ownerUserId)[0] ?? null;
}

/** Entrega una sola vez el respaldo alternativo y lo quita de la cola. */
export function consumeAlternativeDraft(
  ownerUserId: string,
): OwnerEstablishmentValues | null {
  const storage = draftStorage();
  const [first, ...rest] = alternativeDraftsOf(storage, ownerUserId);
  if (!first) return null;
  persistAlternatives(storage, ownerUserId, rest);
  return first;
}

/**
 * Descarta el primer respaldo de la cuenta.
 *
 * Devuelve `true` solo cuando el almacén quedó con la cola sin él. Si
 * `removeItem` falla (o no hace nada), la lista vacía en memoria impide que el
 * respaldo descartado reaparezca en esta pestaña y la página debe decirlo en
 * vez de anunciar un descarte que el navegador conserva.
 */
export function discardAlternativeDraft(ownerUserId: string): boolean {
  const storage = draftStorage();
  const [, ...rest] = alternativeDraftsOf(storage, ownerUserId);
  return persistAlternatives(storage, ownerUserId, rest);
}

/**
 * Mueve el borrador vigente de la cuenta al respaldo alternativo.
 *
 * Lo usa el asistente al recuperar el respaldo: el borrador que estaba activo
 * no se pierde, pasa a ocupar el lugar del respaldo y se puede recuperar de
 * vuelta. Mismo criterio de persistencia que el resto: si `setItem` falla, la
 * copia en memoria guarda la versión más reciente.
 */
export function stashAlternativeDraft(
  ownerUserId: string,
  values: OwnerEstablishmentValues,
): void {
  saveAlternativeDraft(draftStorage(), ownerUserId, values);
}

/**
 * Primer borrador de la cuenta autenticada.
 *
 * Consume el borrador anónimo — el traspaso intencional tras iniciar sesión —
 * y lo mueve a la clave de la cuenta. Protecciones:
 *
 * - El traspaso se vincula a la cuenta antes de entregar sus datos. La marca
 *   es duradera cuando `setItem` funciona y en memoria cuando también falla;
 *   así una clave anónima que no se pudo borrar no queda a la vista de otra
 *   cuenta de la misma pestaña.
 * - Si la cuenta ya tenía su propio borrador, ese se conserva y el traspaso
 *   queda como respaldo alternativo de la misma cuenta, recuperable con
 *   `readAlternativeDraft` / `consumeAlternativeDraft`; nunca se descarta en
 *   silencio. Un traspaso nuevo (T2) se suma al que ya esperaba (T1): los dos
 *   siguen accesibles para esa cuenta y ninguno pasa a otra.
 * - Si la escritura por cuenta falla, la copia en memoria conserva la versión
 *   nueva aunque el almacén guarde una anterior.
 */
export function adoptEstablishmentDraft(
  ownerUserId: string,
): OwnerEstablishmentValues | null {
  const storage = draftStorage();
  const storedOwn = storage ? readDraftAt(storage, draftKey(ownerUserId)) : null;
  const backup = unpersistedOwnerDrafts.get(ownerUserId) ?? null;
  // El respaldo solo se escribe cuando la persistencia falló, así que es más
  // nuevo que cualquier copia anterior del almacén.
  const own = backup ?? storedOwn;

  if (!storage) return own;

  const claim = readAnonymousClaim(storage);
  // Si el traspaso ya es de otra cuenta, no hay nada que adoptar. Si ya es de
  // esta, se permite releerlo para recuperarlo tras una recarga.
  const anonymous =
    claim && claim !== ownerUserId
      ? null
      : readDraftAt(storage, ONBOARDING_DRAFT_KEY);
  if (!anonymous) return own;

  const freshTransfer = claim !== ownerUserId;
  if (freshTransfer) claimAnonymousDraft(storage, ownerUserId);

  if (own) {
    // No se pierde el anónimo: se suma a los respaldos del dueño, junto al que
    // hubiera llegado antes. Si es el mismo borrador que ya tiene, no se
    // duplica.
    if (freshTransfer && !sameDraft(anonymous, own)) {
      saveAlternativeDraft(storage, ownerUserId, anonymous);
    }
    removeAnonymousDraft(storage);
    return own;
  }

  const adopted = writeDraftAt(storage, draftKey(ownerUserId), anonymous);
  if (sameDraft(readDraftAt(storage, draftKey(ownerUserId)), adopted)) {
    unpersistedOwnerDrafts.delete(ownerUserId);
  } else {
    unpersistedOwnerDrafts.set(ownerUserId, adopted);
  }
  removeAnonymousDraft(storage);
  return adopted;
}
