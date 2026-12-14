import {
  establishmentIdempotencyKey,
  type PortalEstablishmentInput,
} from '../api/portal';
import { ownerEstablishmentSchema, type OwnerEstablishmentValues } from './schemas';

/**
 * Intento de alta de sede autenticada pendiente de respuesta.
 *
 * Guarda, por cuenta, el cuerpo y la clave exactos que se enviaron: si la
 * respuesta se pierde (red, timeout, salida de la página) el mismo usuario
 * puede reintentar y la API devuelve el alta original en vez de duplicarla.
 *
 * Nunca contiene cédula, correo ni contraseña: solo los datos de la sede.
 * La clave incluye la huella del cuerpo, así que un cuerpo distinto estrena
 * clave y jamás reutiliza una clave con otros datos.
 */
export const ONBOARDING_ATTEMPT_KEY_PREFIX = 'globalsport.onboarding.attempt.v1';

export interface PendingEstablishmentAttempt {
  userId: string;
  input: PortalEstablishmentInput;
  idempotencyKey: string;
  /**
   * Marca monótona de cuándo empezó el intento. Ordena intentos y acuses de la
   * misma cuenta: un acuse de un intento anterior nunca reemplaza al de un
   * alta posterior, aunque su respuesta llegue después (o tras una recarga).
   */
  startedAt: number;
}

let lastStamp = 0;

/** Marca estrictamente creciente, incluso con dos envíos en el mismo ms. */
export function nextOnboardingStamp(): number {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp;
}

type AttemptStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function attemptStorage(): AttemptStorage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function attemptKey(userId: string): string {
  return `${ONBOARDING_ATTEMPT_KEY_PREFIX}.${userId}`;
}

function toInput(values: OwnerEstablishmentValues): PortalEstablishmentInput {
  const normalized = ownerEstablishmentSchema.parse(values);
  return {
    name: normalized.name,
    slug: normalized.slug,
    timezone: normalized.timezone,
    currency: normalized.currency,
    transferKey: normalized.transferKey,
  };
}

function sameInput(
  left: PortalEstablishmentInput,
  right: PortalEstablishmentInput,
): boolean {
  return (
    left.name === right.name &&
    left.slug === right.slug &&
    left.timezone === right.timezone &&
    left.currency === right.currency &&
    left.transferKey === right.transferKey
  );
}

/** Devuelve el intento pendiente de la cuenta, si sigue siendo válido. */
export function readEstablishmentAttempt(
  userId: string,
): PendingEstablishmentAttempt | null {
  const storage = attemptStorage();
  if (!storage) return null;

  let raw: string | null;
  try {
    raw = storage.getItem(attemptKey(userId));
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<PendingEstablishmentAttempt>;
    if (parsed.userId !== userId) return null;
    if (typeof parsed.idempotencyKey !== 'string' || !parsed.idempotencyKey) {
      return null;
    }
    const input = ownerEstablishmentSchema.safeParse(parsed.input);
    if (!input.success) return null;
    return {
      userId,
      input: toInput(input.data),
      idempotencyKey: parsed.idempotencyKey,
      // Un intento guardado antes de existir la marca se ordena como el más
      // antiguo: nunca desplaza a un acuse posterior.
      startedAt:
        typeof parsed.startedAt === 'number' && Number.isFinite(parsed.startedAt)
          ? parsed.startedAt
          : 0,
    };
  } catch {
    return null;
  }
}

export function clearEstablishmentAttempt(userId: string): void {
  const storage = attemptStorage();
  if (!storage) return;
  try {
    storage.removeItem(attemptKey(userId));
  } catch {
    /* nada que limpiar */
  }
}

/**
 * Borra el intento solo si sigue siendo el que produjo una respuesta (201):
 * una respuesta tardía no puede consumir el intento nuevo que la persona
 * guardó mientras esperaba.
 */
export function clearEstablishmentAttemptIfCurrent(
  userId: string,
  idempotencyKey: string,
): void {
  const stored = readEstablishmentAttempt(userId);
  if (!stored || stored.idempotencyKey !== idempotencyKey) return;
  clearEstablishmentAttempt(userId);
}

/**
 * Intento a enviar para estos datos.
 *
 * Si la cuenta ya tiene un intento con el mismo cuerpo se reutiliza tal cual
 * (misma clave, mismos valores) para recuperar el alta que quedó sin respuesta.
 * Si el cuerpo cambió, el intento anterior se descarta y se estrena clave.
 */
export function establishmentAttemptFor(
  userId: string,
  values: OwnerEstablishmentValues,
): PendingEstablishmentAttempt {
  const input = toInput(values);
  const stored = readEstablishmentAttempt(userId);
  if (stored && sameInput(stored.input, input)) return stored;

  const attempt: PendingEstablishmentAttempt = {
    userId,
    input,
    idempotencyKey: establishmentIdempotencyKey(input),
    startedAt: nextOnboardingStamp(),
  };
  const storage = attemptStorage();
  if (storage) {
    try {
      storage.setItem(attemptKey(userId), JSON.stringify(attempt));
    } catch {
      /* sin almacenamiento el envío sigue funcionando en memoria */
    }
  }
  return attempt;
}
