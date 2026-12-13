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
 */
export const ONBOARDING_DRAFT_KEY = 'globalsport.onboarding.establishment.v1';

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

/** Devuelve el borrador solo si sigue siendo una sede válida. */
export function readEstablishmentDraft(): OwnerEstablishmentValues | null {
  const storage = draftStorage();
  if (!storage) return null;

  let raw: string | null;
  try {
    raw = storage.getItem(ONBOARDING_DRAFT_KEY);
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

/** Guarda y devuelve el borrador normalizado; descarta claves desconocidas. */
export function saveEstablishmentDraft(
  values: OwnerEstablishmentValues,
): OwnerEstablishmentValues {
  const normalized = ownerEstablishmentSchema.parse(values);
  const storage = draftStorage();
  if (storage) {
    try {
      storage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(normalized));
    } catch {
      /* sin almacenamiento el wizard sigue funcionando en memoria */
    }
  }
  return normalized;
}

export function clearEstablishmentDraft(): void {
  const storage = draftStorage();
  if (!storage) return;
  try {
    storage.removeItem(ONBOARDING_DRAFT_KEY);
  } catch {
    /* nada que limpiar */
  }
}
