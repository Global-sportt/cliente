/**
 * Acuse de un alta de sede ya confirmada por la API (201) que la persona no
 * llegó a adoptar: salió de la página, la navegación falló o la respuesta
 * llegó después del desmontaje.
 *
 * Se guarda por cuenta y se correlaciona con la clave de idempotencia del
 * intento que la produjo, para no consumir un intento ni un borrador nuevos.
 * Solo lleva datos no sensibles: nunca la llave de transferencias.
 */
export interface EstablishmentConfirmation {
  userId: string;
  establishmentId: string;
  idempotencyKey: string;
  name: string;
  /**
   * Marca del intento que produjo el acuse. Un 201 de un intento anterior no
   * reemplaza la confirmación de un alta posterior de la misma cuenta.
   */
  startedAt: number;
}

export const ONBOARDING_CONFIRMATION_KEY_PREFIX =
  'globalsport.onboarding.confirmation.v1';

type ConfirmationStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Copia en memoria por cuenta. Guarda el acuse cuando el navegador rechaza
 * persistirlo (cuota llena, modo privado) y un `null` cuando la limpieza no se
 * pudo verificar: así el acuse sobrevive al desmontaje y una versión anterior
 * que quedó en el almacén no reaparece después de consumirlo.
 */
const confirmationCache = new Map<string, EstablishmentConfirmation | null>();

function confirmationStorage(): ConfirmationStorage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function confirmationKey(userId: string): string {
  return `${ONBOARDING_CONFIRMATION_KEY_PREFIX}.${userId}`;
}

function sameConfirmation(
  left: EstablishmentConfirmation | null,
  right: EstablishmentConfirmation,
): boolean {
  return (
    left !== null &&
    left.userId === right.userId &&
    left.establishmentId === right.establishmentId &&
    left.idempotencyKey === right.idempotencyKey &&
    left.name === right.name &&
    left.startedAt === right.startedAt
  );
}

/** Versión del almacén, sin considerar la copia en memoria. */
function readPersistedConfirmation(
  userId: string,
): EstablishmentConfirmation | null {
  const storage = confirmationStorage();
  if (!storage) return null;

  let raw: string | null;
  try {
    raw = storage.getItem(confirmationKey(userId));
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<EstablishmentConfirmation>;
    if (parsed.userId !== userId) return null;
    if (typeof parsed.establishmentId !== 'string' || !parsed.establishmentId) {
      return null;
    }
    if (typeof parsed.idempotencyKey !== 'string' || !parsed.idempotencyKey) {
      return null;
    }
    if (typeof parsed.name !== 'string') return null;
    return {
      userId,
      establishmentId: parsed.establishmentId,
      idempotencyKey: parsed.idempotencyKey,
      name: parsed.name,
      startedAt:
        typeof parsed.startedAt === 'number' && Number.isFinite(parsed.startedAt)
          ? parsed.startedAt
          : 0,
    };
  } catch {
    return null;
  }
}

/**
 * Acuse pendiente de la cuenta, si sigue siendo válido.
 *
 * La copia en memoria solo existe cuando la persistencia falló (o cuando una
 * limpieza no se pudo verificar), así que es la versión más nueva: se lee
 * antes que el almacén, que puede conservar una anterior.
 */
export function readEstablishmentConfirmation(
  userId: string,
): EstablishmentConfirmation | null {
  if (confirmationCache.has(userId)) {
    return confirmationCache.get(userId) ?? null;
  }
  return readPersistedConfirmation(userId);
}

/**
 * Registra el acuse de la cuenta. La página solo lo llama cuando el 201
 * corresponde al intento todavía vigente, así que el último acuse válido
 * reemplaza al anterior.
 *
 * Si `setItem` falla (cuota llena, política) o el almacén devuelve otra cosa,
 * el acuse vive en memoria: la misma cuenta lo recupera al volver a montar la
 * página, sin un segundo POST.
 */
export function saveEstablishmentConfirmation(
  confirmation: EstablishmentConfirmation,
): void {
  const storage = confirmationStorage();
  if (storage) {
    try {
      storage.setItem(
        confirmationKey(confirmation.userId),
        JSON.stringify(confirmation),
      );
    } catch {
      /* la copia en memoria conserva el acuse */
    }
  }
  if (sameConfirmation(readPersistedConfirmation(confirmation.userId), confirmation)) {
    confirmationCache.delete(confirmation.userId);
    return;
  }
  confirmationCache.set(confirmation.userId, confirmation);
}

/**
 * Borra el acuse solo si sigue siendo el que se adoptó (o se descartó): una
 * confirmación nueva de la misma cuenta no se pierde por una respuesta vieja.
 *
 * Cuando `removeItem` falla o no hace nada, deja una marca en memoria para que
 * la versión vieja no reaparezca como acuse al desmontar.
 */
export function clearEstablishmentConfirmationIfKey(
  userId: string,
  idempotencyKey: string,
): void {
  const current = readEstablishmentConfirmation(userId);
  if (!current || current.idempotencyKey !== idempotencyKey) return;

  confirmationCache.delete(userId);
  const storage = confirmationStorage();
  if (!storage) {
    confirmationCache.set(userId, null);
    return;
  }
  try {
    storage.removeItem(confirmationKey(userId));
  } catch {
    confirmationCache.set(userId, null);
    return;
  }
  let leftover: string | null;
  try {
    leftover = storage.getItem(confirmationKey(userId));
  } catch {
    confirmationCache.set(userId, null);
    return;
  }
  if (leftover !== null) confirmationCache.set(userId, null);
}
