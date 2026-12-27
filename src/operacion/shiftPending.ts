/**
 * Operación de retiro pendiente de confirmar.
 *
 * La clave de idempotencia se genera una sola vez antes del primer envío y se
 * conserva junto con los datos exactos del movimiento. Si se pierde la
 * respuesta (o se recarga la pestaña), el reintento reutiliza la misma clave y
 * el mismo cuerpo; nunca se genera otra clave para el mismo retiro.
 */
export interface PendingWithdrawal {
  key: string;
  openingVersion: number;
  amountMinor: number;
  withdrawnByName: string;
}

const PENDING_PREFIX = 'reservas:shift-withdrawal-pending:';

function storageKey(establishmentId: string, shiftId: string): string {
  return `${PENDING_PREFIX}${establishmentId}:${shiftId}`;
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function newWithdrawalKey(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function readPendingWithdrawal(
  establishmentId: string,
  shiftId: string,
  storage: Storage | null = defaultStorage(),
): PendingWithdrawal | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(storageKey(establishmentId, shiftId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const item = parsed as Record<string, unknown>;
    if (
      typeof item.key !== 'string' ||
      item.key.length === 0 ||
      typeof item.openingVersion !== 'number' ||
      !Number.isInteger(item.openingVersion) ||
      item.openingVersion < 1 ||
      typeof item.amountMinor !== 'number' ||
      !Number.isSafeInteger(item.amountMinor) ||
      item.amountMinor < 1 ||
      typeof item.withdrawnByName !== 'string' ||
      item.withdrawnByName.trim().length < 2
    ) {
      return null;
    }
    return {
      key: item.key,
      openingVersion: item.openingVersion,
      amountMinor: item.amountMinor,
      withdrawnByName: item.withdrawnByName,
    };
  } catch {
    return null;
  }
}

export function savePendingWithdrawal(
  establishmentId: string,
  shiftId: string,
  pending: PendingWithdrawal,
  storage: Storage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      storageKey(establishmentId, shiftId),
      JSON.stringify(pending),
    );
  } catch {
    // Sin almacenamiento la operación sigue; el reintento en la misma
    // pestaña mantiene el estado en memoria.
  }
}

export function clearPendingWithdrawal(
  establishmentId: string,
  shiftId: string,
  storage: Storage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(storageKey(establishmentId, shiftId));
  } catch {
    // Nada que limpiar.
  }
}
