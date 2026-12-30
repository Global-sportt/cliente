/**
 * Operación de retiro pendiente de confirmar.
 *
 * La clave de idempotencia se genera una sola vez antes del primer envío y se
 * conserva junto con los datos exactos del movimiento. Cada operación tiene su
 * propio registro: dos pestañas o dos retiros concurrentes del mismo turno no
 * se pisan y confirmar uno solo elimina su propia clave. Si se pierde la
 * respuesta (o se recarga la pestaña), el reintento reutiliza la misma clave y
 * el mismo cuerpo; nunca se genera otra clave para el mismo retiro.
 */
export interface PendingWithdrawal {
  key: string;
  openingVersion: number;
  amountMinor: number;
  withdrawnByName: string;
}

export type PendingResolution = 'confirmed' | 'rejected';

export interface ResolvedPendingWithdrawal extends PendingWithdrawal {
  outcome: PendingResolution;
}

export interface PendingState {
  pending: PendingWithdrawal[];
  cleanups: ResolvedPendingWithdrawal[];
}

const PENDING_PREFIX = 'reservas:shift-withdrawal-pending:';

function shiftPrefix(establishmentId: string, shiftId: string): string {
  return `${PENDING_PREFIX}${encodeURIComponent(establishmentId)}:${encodeURIComponent(shiftId)}:`;
}

function storageKey(
  establishmentId: string,
  shiftId: string,
  key: string,
): string {
  return `${shiftPrefix(establishmentId, shiftId)}${encodeURIComponent(key)}`;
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
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
  }
  throw new Error(
    'No hay generador aleatorio seguro para la clave de idempotencia.',
  );
}

function parsePending(
  raw: string,
  expectedKey: string,
): { item: PendingWithdrawal; outcome: PendingResolution | null } | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const item = parsed as Record<string, unknown>;
    if (
      typeof item.key !== 'string' ||
      item.key.length === 0 ||
      item.key !== expectedKey ||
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
    let outcome: PendingResolution | null = null;
    if (item.outcome !== undefined) {
      if (item.outcome !== 'confirmed' && item.outcome !== 'rejected') {
        return null;
      }
      outcome = item.outcome;
    }
    return {
      item: {
        key: item.key,
        openingVersion: item.openingVersion,
        amountMinor: item.amountMinor,
        withdrawnByName: item.withdrawnByName,
      },
      outcome,
    };
  } catch {
    return null;
  }
}

/**
 * Devuelve pendientes y resoluciones cuya limpieza local quedó pendiente.
 *
 * `null` significa que el almacenamiento no está disponible o falló la
 * lectura: el llamador debe conservar el respaldo en memoria. Un resultado
 * con listas vacías significa que la lectura funcionó y no hay registros.
 */
export function readPendingState(
  establishmentId: string,
  shiftId: string,
  storage: Storage | null = defaultStorage(),
): PendingState | null {
  if (!storage) return null;
  try {
    const prefix = shiftPrefix(establishmentId, shiftId);
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
    const pending: PendingWithdrawal[] = [];
    const cleanups: ResolvedPendingWithdrawal[] = [];
    for (const keyName of keys) {
      const raw = storage.getItem(keyName);
      if (!raw) continue;
      const encodedKey = keyName.slice(prefix.length);
      let decodedKey: string;
      try {
        decodedKey = decodeURIComponent(encodedKey);
      } catch {
        continue;
      }
      const parsed = parsePending(raw, decodedKey);
      if (!parsed) continue;
      if (parsed.outcome === null) {
        pending.push(parsed.item);
      } else {
        cleanups.push({ ...parsed.item, outcome: parsed.outcome });
      }
    }
    return {
      pending: pending.sort((left, right) => left.key.localeCompare(right.key)),
      cleanups: cleanups.sort((left, right) => left.key.localeCompare(right.key)),
    };
  } catch {
    return null;
  }
}

export interface PendingScope {
  shiftId: string;
  pending: PendingWithdrawal[];
  cleanups: ResolvedPendingWithdrawal[];
}

/**
 * Devuelve todos los ámbitos con registros guardados para una sede.
 *
 * La recuperación no depende de que el turno siga apareciendo en el listado
 * diario o mensual: el ámbito se reconstruye desde el prefijo persistido.
 * `null` indica que el almacenamiento no está disponible o falló la lectura.
 */
export function readPendingScopes(
  establishmentId: string,
  storage: Storage | null = defaultStorage(),
): PendingScope[] | null {
  if (!storage) return null;
  try {
    const prefix = `${PENDING_PREFIX}${encodeURIComponent(establishmentId)}:`;
    const scopes = new Map<string, PendingScope>();
    for (let index = 0; index < storage.length; index += 1) {
      const keyName = storage.key(index);
      if (!keyName || !keyName.startsWith(prefix)) continue;
      const remainder = keyName.slice(prefix.length);
      const separator = remainder.indexOf(':');
      if (separator <= 0) continue;
      const encodedShiftId = remainder.slice(0, separator);
      const encodedKey = remainder.slice(separator + 1);
      if (!encodedKey) continue;
      let shiftId: string;
      let decodedKey: string;
      try {
        shiftId = decodeURIComponent(encodedShiftId);
        decodedKey = decodeURIComponent(encodedKey);
      } catch {
        continue;
      }
      if (!shiftId) continue;
      const raw = storage.getItem(keyName);
      if (!raw) continue;
      const parsed = parsePending(raw, decodedKey);
      if (!parsed) continue;
      let scope = scopes.get(shiftId);
      if (!scope) {
        scope = { shiftId, pending: [], cleanups: [] };
        scopes.set(shiftId, scope);
      }
      if (parsed.outcome === null) {
        scope.pending.push(parsed.item);
      } else {
        scope.cleanups.push({ ...parsed.item, outcome: parsed.outcome });
      }
    }
    return Array.from(scopes.values())
      .map((scope) => ({
        ...scope,
        pending: scope.pending.sort((left, right) =>
          left.key.localeCompare(right.key),
        ),
        cleanups: scope.cleanups.sort((left, right) =>
          left.key.localeCompare(right.key),
        ),
      }))
      .sort((left, right) => left.shiftId.localeCompare(right.shiftId));
  } catch {
    return null;
  }
}

/**
 * Devuelve todos los pendientes del turno ordenados por clave.
 *
 * `null` significa que el almacenamiento no está disponible o falló la
 * lectura: el llamador debe conservar el respaldo en memoria. Un arreglo
 * vacío significa que la lectura funcionó y no hay pendientes.
 */
export function readPendingWithdrawals(
  establishmentId: string,
  shiftId: string,
  storage: Storage | null = defaultStorage(),
): PendingWithdrawal[] | null {
  const state = readPendingState(establishmentId, shiftId, storage);
  return state ? state.pending : null;
}

/**
 * Persiste un pendiente en su propio registro. Devuelve `false` si el
 * almacenamiento falta o falla; el llamador no debe enviar sin clave
 * recuperable.
 */
export function savePendingWithdrawal(
  establishmentId: string,
  shiftId: string,
  pending: PendingWithdrawal,
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      storageKey(establishmentId, shiftId, pending.key),
      JSON.stringify(pending),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Conserva el resultado ya confirmado/rechazado para que un remontaje no lo
 * vuelva a mostrar como operación pendiente de reenvío. La limpieza local
 * posterior sigue siendo únicamente borrar el registro.
 */
export function markPendingResolved(
  establishmentId: string,
  shiftId: string,
  pending: PendingWithdrawal,
  outcome: PendingResolution,
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      storageKey(establishmentId, shiftId, pending.key),
      JSON.stringify({ ...pending, outcome }),
    );
    return true;
  } catch {
    return false;
  }
}

/** Elimina únicamente el registro de la clave confirmada o rechazada. */
export function clearPendingWithdrawal(
  establishmentId: string,
  shiftId: string,
  key: string,
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(storageKey(establishmentId, shiftId, key));
    return true;
  } catch {
    return false;
  }
}
