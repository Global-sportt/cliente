import type { PermissionsSnapshot } from '../api/permissions';

/**
 * Caché en memoria de la última instantánea de permisos por sede.
 *
 * La API responde `Cache-Control: private, no-cache` con ETag: el navegador
 * revalida y entrega un 200 al JS aunque el servidor conteste 304. El portal no
 * persiste nada: cada entrada se identifica con `establishmentId + version`, una
 * versión nueva reemplaza a la anterior de esa sede y ninguna entrada se sirve
 * a otra sede. Login, logout y cambio de usuario vacían el mapa completo.
 */

const SELF_KEY = 'self';

const snapshots = new Map<string, PermissionsSnapshot>();

function venueKey(establishmentId: string | null): string {
  return establishmentId ?? SELF_KEY;
}

function snapshotKey(snapshot: PermissionsSnapshot): string {
  return `${venueKey(snapshot.establishmentId)}@${snapshot.version}`;
}

/** Última instantánea guardada para esa sede, o `undefined` si no hay. */
export function readPermissionsCache(
  establishmentId?: string,
): PermissionsSnapshot | undefined {
  const prefix = `${venueKey(establishmentId ?? null)}@`;
  for (const [key, snapshot] of snapshots) {
    if (key.startsWith(prefix)) return snapshot;
  }
  return undefined;
}

/**
 * Guarda la instantánea. Si esa sede y versión ya estaban en memoria devuelve
 * la entrada existente para conservar la identidad del objeto.
 */
export function rememberPermissions(
  snapshot: PermissionsSnapshot,
): PermissionsSnapshot {
  const key = snapshotKey(snapshot);
  const cached = snapshots.get(key);
  if (cached) return cached;

  const prefix = `${venueKey(snapshot.establishmentId)}@`;
  for (const previous of snapshots.keys()) {
    if (previous.startsWith(prefix)) snapshots.delete(previous);
  }
  snapshots.set(key, snapshot);
  return snapshot;
}

export function clearPermissionsCache(): void {
  snapshots.clear();
}
