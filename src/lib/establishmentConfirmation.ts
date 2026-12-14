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

/** Acuse pendiente de la cuenta, si sigue siendo válido. */
export function readEstablishmentConfirmation(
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
 * Registra el acuse de la cuenta. La página solo lo llama cuando el 201
 * corresponde al intento todavía vigente, así que el último acuse válido
 * reemplaza al anterior.
 */
export function saveEstablishmentConfirmation(
  confirmation: EstablishmentConfirmation,
): void {
  const storage = confirmationStorage();
  if (!storage) return;
  try {
    storage.setItem(
      confirmationKey(confirmation.userId),
      JSON.stringify(confirmation),
    );
  } catch {
    /* sin almacenamiento el flujo en pantalla sigue funcionando */
  }
}

/**
 * Borra el acuse solo si sigue siendo el que se adoptó (o se descartó): una
 * confirmación nueva de la misma cuenta no se pierde por una respuesta vieja.
 */
export function clearEstablishmentConfirmationIfKey(
  userId: string,
  idempotencyKey: string,
): void {
  const storage = confirmationStorage();
  if (!storage) return;
  const current = readEstablishmentConfirmation(userId);
  if (!current || current.idempotencyKey !== idempotencyKey) return;
  try {
    storage.removeItem(confirmationKey(userId));
  } catch {
    /* nada que limpiar */
  }
}
